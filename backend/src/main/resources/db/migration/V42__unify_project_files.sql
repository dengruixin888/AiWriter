-- Reconcile legacy sync-only files before switching reads and exports to the VFS.
-- A newer VFS edit wins. Both the prior VFS text and the sync journal are retained.
DO $$
DECLARE
    change_row record;
    old_node novel_file_node%ROWTYPE;
    cursor_id uuid;
    parent_path text;
    part text;
    pieces text[];
    text_value text;
BEGIN
    FOR change_row IN
        SELECT DISTINCT ON (project_id,file_path) * FROM project_sync_change
        ORDER BY project_id,file_path,server_revision DESC
    LOOP
        SELECT * INTO old_node FROM novel_file_node
         WHERE project_id=change_row.project_id AND path=change_row.file_path;
        IF FOUND AND (old_node.updated_at > change_row.created_at OR old_node.node_type <> 'FILE') THEN CONTINUE; END IF;
        text_value := coalesce(change_row.content,'');
        IF old_node.id IS NOT NULL THEN
            INSERT INTO novel_file_history(project_id,file_id,operation,revision_before,revision_after,content_before,content_after,actor_id)
            VALUES (old_node.project_id,old_node.id,CASE WHEN change_row.operation='DELETE' THEN 'DELETE' ELSE 'OVERWRITE' END,
                    old_node.revision,old_node.revision+1,old_node.content,change_row.content,change_row.created_by);
            UPDATE novel_file_node SET deleted_at=CASE WHEN change_row.operation='DELETE' THEN change_row.created_at END,
                content=CASE WHEN change_row.operation='DELETE' THEN old_node.content ELSE text_value END,
                summary=left(text_value,500),word_count=length(regexp_replace(text_value,'[[:space:]]','','g')),
                updated_at=change_row.created_at,updated_by=change_row.created_by,revision=revision+1 WHERE id=old_node.id;
        ELSIF change_row.operation='UPSERT' THEN
            pieces := string_to_array(change_row.file_path,'/');
            cursor_id := NULL;
            parent_path := '';
            FOREACH part IN ARRAY pieces[1:cardinality(pieces)-1] LOOP
                parent_path := concat_ws('/',nullif(parent_path,''),part);
                INSERT INTO novel_file_node(project_id,parent_id,path,name,node_type,created_by,updated_by)
                VALUES(change_row.project_id,cursor_id,parent_path,part,'DIRECTORY',change_row.created_by,change_row.created_by)
                ON CONFLICT (project_id,path) DO NOTHING;
                SELECT id INTO STRICT cursor_id FROM novel_file_node WHERE project_id=change_row.project_id
                    AND path=parent_path AND node_type='DIRECTORY' AND deleted_at IS NULL;
            END LOOP;
            INSERT INTO novel_file_node(project_id,parent_id,path,name,node_type,content,summary,word_count,created_by,updated_by,updated_at)
            VALUES(change_row.project_id,cursor_id,change_row.file_path,pieces[cardinality(pieces)],'FILE',text_value,left(text_value,500),
                length(regexp_replace(text_value,'[[:space:]]','','g')),change_row.created_by,change_row.created_by,change_row.created_at);
        END IF;
    END LOOP;
END $$;

-- Give existing VFS-only files a cursor without renumbering any accepted changes.
WITH latest AS (
    SELECT DISTINCT ON (project_id,file_path) * FROM project_sync_change ORDER BY project_id,file_path,server_revision DESC
), delta AS (
    SELECT f.*,coalesce(s.server_revision,0)+row_number() OVER (PARTITION BY f.project_id ORDER BY f.path) AS seq
      FROM novel_file_node f LEFT JOIN project_sync_state s USING(project_id)
      LEFT JOIN latest c ON c.project_id=f.project_id AND c.file_path=f.path
     WHERE f.node_type='FILE' AND ((f.deleted_at IS NULL AND (c.operation IS DISTINCT FROM 'UPSERT' OR c.content IS DISTINCT FROM f.content))
        OR (f.deleted_at IS NOT NULL AND c.operation='UPSERT'))
)
INSERT INTO project_sync_change(id,project_id,file_path,operation,content,content_hash,base_revision,server_revision,device_id,created_by)
SELECT gen_random_uuid(),project_id,path,CASE WHEN deleted_at IS NULL THEN 'UPSERT' ELSE 'DELETE' END,
    CASE WHEN deleted_at IS NULL THEN content END,CASE WHEN deleted_at IS NULL THEN encode(sha256(convert_to(content,'UTF8')),'hex') END,
    seq-1,seq,'vfs',updated_by FROM delta;
INSERT INTO project_sync_state(project_id,server_revision)
SELECT project_id,max(server_revision) FROM project_sync_change GROUP BY project_id
ON CONFLICT(project_id) DO UPDATE SET server_revision=excluded.server_revision;
CREATE UNIQUE INDEX project_sync_revision_unique ON project_sync_change(project_id,server_revision);
