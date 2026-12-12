# Agent World Graph

The local and server indexers only extract explicit Markdown records. Every extracted record starts as `PROPOSED`; it is not sent to generation as a confirmed fact until a user confirms it in the Agent panel.

## Entities

Use a typed heading or an explicit entity record:

```md
## 人物：林澈
## 地点：雾港
实体：FACTION|巡夜队|负责夜间巡查和港区秩序
```

Supported entity types are `CHARACTER`, `LOCATION`, `FACTION`, `ITEM`, `ABILITY`, `EVENT`, and `OTHER`. Chinese labels are accepted for the first six types.

## Facts and Timeline

Each record must be a single line with pipe-separated fields:

```md
事实：林澈|持有|黑刃
关系：林澈|信任|顾遥
时间线：第3年|林澈|加入|巡夜队
```

Fact and relationship rows require subject, predicate, and object. Timeline rows additionally require a temporal scope as the first field. The original source path, revision, content hash, and line number are retained for review and citations.

## Indexing and Review

Local projects update the graph when Agent context reads indexed worldbuilding files. The Agent panel's `世界观图谱` view can also explicitly rebuild the index. Server-backed projects use the project's Agent world reindex endpoint. Rejected and stale entries remain reviewable but are excluded from retrieval. Confirmed entries are invalidated when their source revision or content hash changes.
