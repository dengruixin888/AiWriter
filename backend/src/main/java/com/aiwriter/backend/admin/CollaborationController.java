package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class CollaborationController {
    private final JdbcTemplate db;
    private final AdminAuthorizationService auth;
    private final AuditService audit;
    private final StudioController studio;

    public CollaborationController(JdbcTemplate db,AdminAuthorizationService auth,AuditService audit,StudioController studio) {
        this.db=db; this.auth=auth; this.audit=audit; this.studio=studio;
    }

    public record Ticket(@NotBlank @Size(max=120) String subject,@NotBlank @Size(max=3000) String body) {}
    public record Reply(@NotBlank @Size(max=3000) String body,boolean close) {}
    public record Post(UUID id,@NotBlank @Pattern(regexp="POST|SKILL|PROMPT") String kind,
                       @NotBlank @Size(max=160) String title,@NotBlank @Size(max=50000) String body) {}
    public record Report(@Positive int version,@NotBlank @Size(max=500) String reason) {}
    public record Decision(@NotBlank @Pattern(regexp="KEEP|HIDE") String decision,@NotBlank @Size(max=500) String note) {}
    public record Assignee(UUID user) {}

    @GetMapping("/support")
    public List<Map<String,Object>> tickets(@RequestAttribute UUID userId) {
        return db.queryForList("select id,subject,status,updated_at from support_ticket where user_id=? order by updated_at desc limit 200",userId);
    }

    @PostMapping("/support")
    @Transactional
    public UUID create(@RequestAttribute UUID userId,@Valid @RequestBody Ticket ticket) {
        UUID id=db.queryForObject("insert into support_ticket(user_id,subject) values(?,?) returning id",UUID.class,userId,ticket.subject());
        db.update("insert into support_message(ticket_id,author_id,staff,body) values(?,?,false,?)",id,userId,ticket.body());
        return id;
    }

    @GetMapping("/admin/studio/support")
    public List<Map<String,Object>> queue(@RequestAttribute UUID userId) {
        auth.requirePermission(userId,"support.view","support");
        return db.queryForList("""
            select t.id,t.subject,t.status,t.updated_at,t.assignee,u.display_name assignee_name,
              (select status from admin_approval_request where target_id=t.id and action_type='SUPPORT_COMPENSATE' order by created_at desc limit 1) compensation
              from support_ticket t left join app_user u on u.id=t.assignee
              where (? or t.assignee=?) order by (t.status='CLOSED'),t.updated_at desc limit 200
            """,auth.hasPermission(userId,"support.assign","support"),userId);
    }

    private UUID ticketOwner(UUID id,UUID user,boolean staff,boolean write) {
        boolean supervisor=false;
        if(staff) {
            auth.requirePermission(user,"support.view","support");
            if(write) auth.requirePermission(user,"support.reply","support");
            supervisor=!write && auth.hasPermission(user,"support.assign","support");
        }
        var ticket = db.queryForList("select user_id,status from support_ticket where id=? and (? or "+
                (staff?"assignee":"user_id")+"=?)"+(write?" for update":""),id,supervisor,user)
                .stream().findFirst().orElseThrow(ApiException::forbidden);
        if (write && "CLOSED".equals(ticket.get("status")))
            throw ApiException.conflict("TICKET_CLOSED","工单已关闭，请新建工单");
        return (UUID) ticket.get("user_id");
    }

    @GetMapping("/support/{id}")
    public List<Map<String,Object>> messages(@RequestAttribute UUID userId,@PathVariable UUID id) {
        ticketOwner(id,userId,false,false);
        return thread(id);
    }

    private List<Map<String,Object>> thread(UUID id) {
        return db.queryForList("select id,staff,body,created_at from support_message where ticket_id=? order by id",id);
    }

    @GetMapping("/admin/studio/support/{id}")
    public Map<String,Object> detail(@RequestAttribute UUID userId,@PathVariable UUID id) {
        UUID owner=ticketOwner(id,userId,true,false);
        return Map.of("messages",thread(id),"calls",studio.calls(owner),"ledger",studio.ledgerFor(owner));
    }

    @PostMapping("/support/{id}")
    @Transactional
    public void respond(@RequestAttribute UUID userId,@PathVariable UUID id,@Valid @RequestBody Reply reply) {
        ticketOwner(id,userId,false,true);
        addReply(id,userId,reply,false);
    }

    @PostMapping("/admin/studio/support/{id}")
    @Transactional
    public void answer(@RequestAttribute UUID userId,@PathVariable UUID id,@Valid @RequestBody Reply reply) {
        ticketOwner(id,userId,true,true);
        addReply(id,userId,reply,true);
        audit.record("ADMIN_SUPPORT_REPLY",userId,null,id,Map.of("closed",reply.close()));
    }

    private void addReply(UUID id,UUID user,Reply reply,boolean staff) {
        db.update("insert into support_message(ticket_id,author_id,staff,body) values(?,?,?,?)",id,user,staff,reply.body());
        db.update("update support_ticket set status=?,updated_at=now() where id=?",staff?(reply.close()?"CLOSED":"ANSWERED"):"OPEN",id);
    }

    @PostMapping("/community")
    @Transactional
    public UUID publish(@RequestAttribute UUID userId,@Valid @RequestBody Post post) {
        UUID id=post.id();
        if(id==null) id=db.queryForObject("insert into community_post(author_id,kind) values(?,?) returning id",UUID.class,userId,post.kind());
        else {
            if(db.update("update community_post set updated_at=now() where id=? and author_id=? and kind=? and not hidden",id,userId,post.kind())!=1)
                throw ApiException.forbidden();
            db.queryForObject("select id from community_post where id=? for update",UUID.class,id);
        }
        Integer communityVersion=db.queryForObject("""
            insert into community_version(post_id,version,title,body)
            select ?,coalesce(max(version),0)+1,?,? from community_version where post_id=? returning version
            """,Integer.class,id,post.title(),post.body(),id);
        if(post.kind().equals("SKILL")) {
            var previous=db.queryForList("""
                select b.skill_id,b.skill_version,d.skill_name from community_asset_binding b
                join skill_definition d on d.id=b.skill_id where b.post_id=? order by b.community_version desc limit 1
                """,id);
            UUID skillId;
            int skillVersion;
            String skillName;
            if(previous.isEmpty()) {
                skillId=UUID.randomUUID();
                skillName="community_"+id.toString().replace("-","");
                jdbcSkillInsert(skillId,skillName,post.title(),post.body());
                skillVersion=1;
            } else {
                skillId=(UUID)previous.getFirst().get("skill_id");
                skillName=String.valueOf(previous.getFirst().get("skill_name"));
                skillVersion=db.queryForObject("select coalesce(max(version),0)+1 from skill_version where skill_id=?",Integer.class,skillId);
                db.update("update skill_definition set title=?,description=?,updated_at=now() where id=?",post.title(),post.body().substring(0,Math.min(500,post.body().length())),skillId);
                db.update("insert into skill_version(skill_id,version,instructions) values(?,?,?)",skillId,skillVersion,post.body());
            }
            db.update("insert into community_asset_binding(post_id,community_version,kind,skill_id,skill_version) values(?,?,'SKILL',?,?)",id,communityVersion,skillId,skillVersion);
        } else if(post.kind().equals("PROMPT")) {
            var previous=db.queryForList("""
                select b.prompt_id,b.prompt_version,d.prompt_key from community_asset_binding b
                join prompt_definition d on d.id=b.prompt_id where b.post_id=? order by b.community_version desc limit 1
                """,id);
            UUID promptId;
            int promptVersion;
            if(previous.isEmpty()) {
                promptId=UUID.randomUUID();
                String promptKey="community_"+id.toString().replace("-","");
                db.update("insert into prompt_definition(id,prompt_key,title,description,builtin,enabled) values(?,?,?, ?,false,true)",promptId,promptKey,post.title(),post.body().substring(0,Math.min(500,post.body().length())));
                promptVersion=1;
                db.update("insert into prompt_version(prompt_id,version,content) values(?,?,?)",promptId,promptVersion,post.body());
            } else {
                promptId=(UUID)previous.getFirst().get("prompt_id");
                promptVersion=db.queryForObject("select coalesce(max(version),0)+1 from prompt_version where prompt_id=?",Integer.class,promptId);
                db.update("update prompt_definition set title=?,description=?,updated_at=now() where id=?",post.title(),post.body().substring(0,Math.min(500,post.body().length())),promptId);
                db.update("insert into prompt_version(prompt_id,version,content) values(?,?,?)",promptId,promptVersion,post.body());
            }
            db.update("insert into community_asset_binding(post_id,community_version,kind,prompt_id,prompt_version) values(?,?,'PROMPT',?,?)",id,communityVersion,promptId,promptVersion);
        }
        return id;
    }

    private void jdbcSkillInsert(UUID id,String name,String title,String content) {
        db.update("insert into skill_definition(id,skill_name,title,description,builtin,enabled,bundle_type) values(?,?,?,?,false,true,'FLAT')",
                id,name,title,content.substring(0,Math.min(500,content.length())));
        db.update("insert into skill_version(skill_id,version,instructions) values(?,1,?)",id,content);
    }

    @GetMapping("/community")
    public List<Map<String,Object>> posts(@RequestAttribute UUID userId,@RequestParam(defaultValue="false") boolean recommended) {
        return db.queryForList("""
            select p.id,p.kind,p.updated_at,p.recommended,v.version,v.title,p.author_id=? as mine,u.display_name
            from community_post p join app_user u on u.id=p.author_id join community_version v on v.post_id=p.id
            where not p.hidden and v.version=case when ? then p.recommended else
                (select max(version) from community_version where post_id=p.id) end order by p.updated_at desc limit 200
            """,userId,recommended);
    }

    @GetMapping("/community/{id}")
    public List<Map<String,Object>> versions(@RequestAttribute UUID userId,@PathVariable UUID id) {
        return db.queryForList("""
             select v.version,v.title,v.body,v.created_at from community_version v join community_post p on p.id=v.post_id
             where p.id=? and not p.hidden order by version desc
             """,id);
    }

    @PostMapping("/community/{id}/report")
    @Transactional
    public void report(@RequestAttribute UUID userId,@PathVariable UUID id,@Valid @RequestBody Report report) {
        if(db.update("""
            insert into community_report(post_id,version,reporter,reason)
            select p.id,v.version,?,? from community_post p join community_version v on v.post_id=p.id
            where p.id=? and not p.hidden and v.version=? on conflict do nothing
            """,userId,report.reason(),id,report.version())!=1) throw ApiException.conflict("REPORT_UNAVAILABLE","已举报此版本或内容已下架");
    }

    @GetMapping("/admin/studio/reports")
    public List<Map<String,Object>> reports(@RequestAttribute UUID userId) {
        auth.requirePermission(userId,"community.moderate","community");
        return db.queryForList("""
            select r.id,r.post_id,p.kind,r.version,r.reason,r.assignee,r.decision,r.note,r.created_at,v.title,v.body,u.display_name assignee_name
            from community_report r join community_version v on v.post_id=r.post_id and v.version=r.version
            join community_post p on p.id=r.post_id
            left join app_user u on u.id=r.assignee where (? or r.assignee=?)
            order by (r.decision is not null),r.created_at desc limit 200
            """,auth.hasPermission(userId,"community.assign","community"),userId);
    }

    @PostMapping("/admin/studio/reports/{id}")
    @Transactional
    public void resolve(@RequestAttribute UUID userId,@PathVariable UUID id,@Valid @RequestBody Decision decision) {
        auth.requirePermission(userId,"community.moderate","community");
        if(db.update("update community_report set decision=?,note=? where id=? and assignee=? and decision is null",
                decision.decision(),decision.note(),id,userId)!=1) throw ApiException.conflict("REPORT_CHANGED","此举报已处理或已转派");
        if("HIDE".equals(decision.decision())) {
            UUID postId = db.queryForObject("""
                update community_post set hidden=true,recommended=null
                where id=(select post_id from community_report where id=?) returning id
                """,UUID.class,id);
            db.update("""
                update skill_definition set enabled=false,archived_at=now(),updated_at=now()
                where id in (select skill_id from community_asset_binding where post_id=? and kind='SKILL')
                """,postId);
            db.update("""
                update prompt_definition set enabled=false,archived_at=now(),updated_at=now()
                where id in (select prompt_id from community_asset_binding where post_id=? and kind='PROMPT')
                """,postId);
        }
        audit.record("ADMIN_REPORT_"+decision.decision(),userId,null,id,Map.of());
    }

    private String access(UUID user,String scope) {
        if(!Set.of("support","ai_service","community").contains(scope)) throw ApiException.forbidden();
        auth.requirePermission(user,(scope.equals("ai_service")?"tasks":scope)+".assign",scope);
        return switch(scope) {
            case "support" -> "support.view";
            case "community" -> "community.moderate";
            default -> "tasks.view";
        };
    }

    @GetMapping("/admin/studio/staff/{scope}")
    public List<Map<String,Object>> staff(@RequestAttribute UUID userId,@PathVariable String scope) {
        String key=access(userId,scope);
        return db.queryForList("""
            select u.id,u.display_name from app_user u left join admin_role_member m on m.user_id=u.id
            where u.role='ADMIN' and (m.user_id is null or exists(select 1 from admin_role_permission p
              join admin_role r on p.role_id=r.id and r.active where p.role_id=m.role_id and p.permission_key=?
              and p.scope_key in ('*',?))) order by u.display_name
            """,key,scope);
    }

    @PutMapping("/admin/studio/{scope:support|community}/{id}/assignment")
    @Transactional
    public void assign(@RequestAttribute UUID userId,@PathVariable String scope,@PathVariable UUID id,@RequestBody Assignee assignee) {
        String key=access(userId,scope);
        if(assignee.user()!=null) auth.requirePermission(assignee.user(),key,scope);
        String sql=scope.equals("support")?"update support_ticket set assignee=? where id=? and status<>'CLOSED'":
                "update community_report set assignee=? where id=? and decision is null";
        if(db.update(sql,assignee.user(),id)!=1) throw ApiException.conflict("ASSIGNMENT_CHANGED","任务已处理");
        audit.record("ADMIN_ASSIGN_"+scope,userId,null,id,Map.of("assignee",String.valueOf(assignee.user())));
    }
}
