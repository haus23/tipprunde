// Written by `reylo generate typescript` from its own directory: edit the queries and run it again, never this file.
import * as reylo from "reylo/module";
import type { Query } from "reylo";

/**
 * Messages from others after :after — the reader's own never count as unread.
 *
 * ```sql
 * select count(*) as unread
 * from messages
 * where id > :after and user_id <> :user_id
 * ```
 */
export const countUnread = reylo.defineSqliteQuery({
  sql: "-- Messages from others after :after — the reader's own never count as unread.\nselect count(*) as unread\nfrom messages\nwhere id > :after and user_id <> :user_id\n",
  params: ["after","user_id"],
  cardinality: "one",
  readOnly: true,
  text: "-- Messages from others after :after — the reader's own never count as unread.\nselect count(*) as unread\nfrom messages\nwhere id > ? and user_id <> ?",
  order: ["after","user_id"],
  marks: [[130,131],[147,148]],
  inputs: {"after":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false},"user_id":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false}},
  columns: [["unread","int"]],
  row: (v) => ({ "unread": v[0] }),
  valueChecks: { nonFinite: reylo.nonFiniteCheck },
  source: "app/lib/chat/count_unread.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<{ after: number; user_id: number }, { unread: number }, "one", "sqlite", import("reylo").SqliteQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [{ readonly name: "unread"; decode(value: string | number | bigint | Uint8Array): number }] } };
};
export declare namespace countUnread {
  type Params = { after: number; user_id: number };
  type Row = { unread: number };
  type QueryError = import("reylo").SqliteQueryError<{}>;
}

/**
 * ```sql
 * select last_read_id
 * from read_state
 * where user_id = :user_id
 * ```
 */
export const getReadState = reylo.defineSqliteQuery({
  sql: "select last_read_id\nfrom read_state\nwhere user_id = :user_id\n",
  params: ["user_id"],
  cardinality: "maybeOne",
  readOnly: true,
  text: "select last_read_id\nfrom read_state\nwhere user_id = ?",
  order: ["user_id"],
  marks: [[52,53]],
  inputs: {"user_id":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false}},
  columns: [["last_read_id","int"]],
  row: (v) => ({ "last_read_id": v[0] }),
  valueChecks: { nonFinite: reylo.nonFiniteCheck },
  source: "app/lib/chat/get_read_state.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<{ user_id: number }, { last_read_id: number }, "maybeOne", "sqlite", import("reylo").SqliteQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [{ readonly name: "last_read_id"; decode(value: string | number | bigint | Uint8Array): number }] } };
};
export declare namespace getReadState {
  type Params = { user_id: number };
  type Row = { last_read_id: number };
  type QueryError = import("reylo").SqliteQueryError<{}>;
}

/**
 * ```sql
 * insert into messages (user_id, body)
 * values (:user_id, :body)
 * returning id, user_id, body, created_at
 * ```
 */
export const insertMessage = reylo.defineSqliteQuery({
  sql: "insert into messages (user_id, body)\nvalues (:user_id, :body)\nreturning id, user_id, body, created_at\n",
  params: ["user_id","body"],
  cardinality: "one",
  text: "insert into messages (user_id, body)\nvalues (?, ?)\nreturning id, user_id, body, created_at",
  order: ["user_id","body"],
  marks: [[45,46],[48,49]],
  inputs: {"user_id":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false},"body":{"type":{"kind":"text","encoding":"UTF-8","ill_formed":true},"kind":"text","nullable":false}},
  columns: [["id","int"],["user_id","int"],["body","text"],["created_at","text"]],
  row: (v) => ({ "id": v[0], "user_id": v[1], "body": v[2], "created_at": v[3] }),
  valueChecks: { nonFinite: reylo.nonFiniteCheck },
  source: "app/lib/chat/insert_message.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<{ user_id: number; body: string }, { id: number; user_id: number; body: string; created_at: string }, "one", "sqlite", import("reylo").SqliteQueryError<{
  "SQLITE_CONSTRAINT": { columns: readonly ["body"] | readonly ["created_at"] | readonly ["id"] | readonly ["rowid"] | readonly ["user_id"]; table: "messages" };
  "SQLITE_CONSTRAINT_DATATYPE": { columns: readonly ["body"] | readonly ["created_at"] | readonly ["id"] | readonly ["user_id"]; table: "messages" };
  "SQLITE_CONSTRAINT_NOTNULL": { columns: readonly ["body"] | readonly ["created_at"] | readonly ["id"] | readonly ["user_id"]; table: "messages" };
  "SQLITE_CONSTRAINT_PRIMARYKEY": { columns: readonly ["id"]; table: "messages" };
  "SQLITE_CONSTRAINT_ROWID": { columns: readonly ["rowid"]; table: "messages" };
}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string | number | bigint | Uint8Array): number }, { readonly name: "user_id"; decode(value: string | number | bigint | Uint8Array): number }, { readonly name: "body"; decode(value: string | number | bigint | Uint8Array): string }, { readonly name: "created_at"; decode(value: string | number | bigint | Uint8Array): string }] } };
};
export declare namespace insertMessage {
  type Params = { user_id: number; body: string };
  type Row = { id: number; user_id: number; body: string; created_at: string };
  type QueryError = import("reylo").SqliteQueryError<{
    "SQLITE_CONSTRAINT": { columns: readonly ["body"] | readonly ["created_at"] | readonly ["id"] | readonly ["rowid"] | readonly ["user_id"]; table: "messages" };
    "SQLITE_CONSTRAINT_DATATYPE": { columns: readonly ["body"] | readonly ["created_at"] | readonly ["id"] | readonly ["user_id"]; table: "messages" };
    "SQLITE_CONSTRAINT_NOTNULL": { columns: readonly ["body"] | readonly ["created_at"] | readonly ["id"] | readonly ["user_id"]; table: "messages" };
    "SQLITE_CONSTRAINT_PRIMARYKEY": { columns: readonly ["id"]; table: "messages" };
    "SQLITE_CONSTRAINT_ROWID": { columns: readonly ["rowid"]; table: "messages" };
  }>;
}

/**
 * A page of the history, newest first, older than :before — the id of the
 * oldest message already loaded. The first page passes a value above every id.
 *
 * ```sql
 * select id, user_id, body, created_at
 * from messages
 * where id < :before
 * order by id desc
 * limit :limit
 * ```
 */
export const listMessages = reylo.defineSqliteQuery({
  sql: "-- A page of the history, newest first, older than :before — the id of the\n-- oldest message already loaded. The first page passes a value above every id.\nselect id, user_id, body, created_at\nfrom messages\nwhere id < :before\norder by id desc\nlimit :limit\n",
  params: ["before","limit"],
  cardinality: "many",
  readOnly: true,
  text: "-- A page of the history, newest first, older than :before — the id of the\n-- oldest message already loaded. The first page passes a value above every id.\nselect id, user_id, body, created_at\nfrom messages\nwhere id < ?\norder by id desc\nlimit ?",
  order: ["before","limit"],
  marks: [[217,218],[242,243]],
  inputs: {"before":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false},"limit":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false}},
  columns: [["id","int"],["user_id","int"],["body","text"],["created_at","text"]],
  row: (v) => ({ "id": v[0], "user_id": v[1], "body": v[2], "created_at": v[3] }),
  valueChecks: { nonFinite: reylo.nonFiniteCheck },
  source: "app/lib/chat/list_messages.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<{ before: number; limit: number }, { id: number; user_id: number; body: string; created_at: string }, "many", "sqlite", import("reylo").SqliteQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string | number | bigint | Uint8Array): number }, { readonly name: "user_id"; decode(value: string | number | bigint | Uint8Array): number }, { readonly name: "body"; decode(value: string | number | bigint | Uint8Array): string }, { readonly name: "created_at"; decode(value: string | number | bigint | Uint8Array): string }] } };
};
export declare namespace listMessages {
  type Params = { before: number; limit: number };
  type Row = { id: number; user_id: number; body: string; created_at: string };
  type QueryError = import("reylo").SqliteQueryError<{}>;
}

/**
 * What arrived after :after — the newest message already loaded — oldest
 * first, so it appends as it comes.
 *
 * ```sql
 * select id, user_id, body, created_at
 * from messages
 * where id > :after
 * order by id
 * limit :limit
 * ```
 */
export const listNewer = reylo.defineSqliteQuery({
  sql: "-- What arrived after :after — the newest message already loaded — oldest\n-- first, so it appends as it comes.\nselect id, user_id, body, created_at\nfrom messages\nwhere id > :after\norder by id\nlimit :limit\n",
  params: ["after","limit"],
  cardinality: "many",
  readOnly: true,
  text: "-- What arrived after :after — the newest message already loaded — oldest\n-- first, so it appends as it comes.\nselect id, user_id, body, created_at\nfrom messages\nwhere id > ?\norder by id\nlimit ?",
  order: ["after","limit"],
  marks: [[173,174],[193,194]],
  inputs: {"after":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false},"limit":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false}},
  columns: [["id","int"],["user_id","int"],["body","text"],["created_at","text"]],
  row: (v) => ({ "id": v[0], "user_id": v[1], "body": v[2], "created_at": v[3] }),
  valueChecks: { nonFinite: reylo.nonFiniteCheck },
  source: "app/lib/chat/list_newer.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<{ after: number; limit: number }, { id: number; user_id: number; body: string; created_at: string }, "many", "sqlite", import("reylo").SqliteQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [{ readonly name: "id"; decode(value: string | number | bigint | Uint8Array): number }, { readonly name: "user_id"; decode(value: string | number | bigint | Uint8Array): number }, { readonly name: "body"; decode(value: string | number | bigint | Uint8Array): string }, { readonly name: "created_at"; decode(value: string | number | bigint | Uint8Array): string }] } };
};
export declare namespace listNewer {
  type Params = { after: number; limit: number };
  type Row = { id: number; user_id: number; body: string; created_at: string };
  type QueryError = import("reylo").SqliteQueryError<{}>;
}

/**
 * Read up to :last_read_id. Never moves back: a stale tab reporting an older
 * position must not undo what another device has read since.
 *
 * ```sql
 * insert into read_state (user_id, last_read_id)
 * values (:user_id, :last_read_id)
 * on conflict (user_id) do update
 * set last_read_id = max(last_read_id, excluded.last_read_id)
 * ```
 */
export const markRead = reylo.defineSqliteQuery({
  sql: "-- Read up to :last_read_id. Never moves back: a stale tab reporting an older\n-- position must not undo what another device has read since.\ninsert into read_state (user_id, last_read_id)\nvalues (:user_id, :last_read_id)\non conflict (user_id) do update\nset last_read_id = max(last_read_id, excluded.last_read_id)\n",
  params: ["user_id","last_read_id"],
  cardinality: "none",
  text: "-- Read up to :last_read_id. Never moves back: a stale tab reporting an older\n-- position must not undo what another device has read since.\ninsert into read_state (user_id, last_read_id)\nvalues (?, ?)\non conflict (user_id) do update\nset last_read_id = max(last_read_id, excluded.last_read_id)",
  order: ["user_id","last_read_id"],
  marks: [[195,196],[198,199]],
  inputs: {"user_id":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false},"last_read_id":{"type":{"kind":"integer","bits":64},"kind":"int","nullable":false}},
  columns: [],
  valueChecks: { nonFinite: reylo.nonFiniteCheck },
  source: "app/lib/chat/mark_read.sql",
  sqlcommenter: true,
  drivers: [reylo.knexDriver, reylo.effectSqliteDriver, reylo.durableObjectDriver, reylo.sqliteWasmDriver, reylo.sqlJsDriver, reylo.syncSqliteDriver, reylo.bunSqliteDriver, reylo.libsqlDriver, reylo.tursoDriver, reylo.sqlitePackageDriver, reylo.sqlite3Driver, reylo.d1Driver],
}) as Query<{ user_id: number; last_read_id: number }, never, "none", "sqlite", import("reylo").SqliteQueryError<{
  "SQLITE_CONSTRAINT": { columns: readonly ["last_read_id"] | readonly ["rowid"] | readonly ["user_id"]; table: "read_state" };
  "SQLITE_CONSTRAINT_DATATYPE": { columns: readonly ["last_read_id"] | readonly ["user_id"]; table: "read_state" };
  "SQLITE_CONSTRAINT_NOTNULL": { columns: readonly ["last_read_id"] | readonly ["user_id"]; table: "read_state" };
  "SQLITE_CONSTRAINT_PRIMARYKEY": { columns: readonly ["user_id"]; table: "read_state" };
  "SQLITE_CONSTRAINT_ROWID": { columns: readonly ["rowid"]; table: "read_state" };
}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [] } };
};
export declare namespace markRead {
  type Params = { user_id: number; last_read_id: number };
  type Row = never;
  type QueryError = import("reylo").SqliteQueryError<{
    "SQLITE_CONSTRAINT": { columns: readonly ["last_read_id"] | readonly ["rowid"] | readonly ["user_id"]; table: "read_state" };
    "SQLITE_CONSTRAINT_DATATYPE": { columns: readonly ["last_read_id"] | readonly ["user_id"]; table: "read_state" };
    "SQLITE_CONSTRAINT_NOTNULL": { columns: readonly ["last_read_id"] | readonly ["user_id"]; table: "read_state" };
    "SQLITE_CONSTRAINT_PRIMARYKEY": { columns: readonly ["user_id"]; table: "read_state" };
    "SQLITE_CONSTRAINT_ROWID": { columns: readonly ["rowid"]; table: "read_state" };
  }>;
}
