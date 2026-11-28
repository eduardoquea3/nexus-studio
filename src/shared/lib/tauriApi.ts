import { invoke, isTauri } from "@tauri-apps/api/core";
import { load } from "@tauri-apps/plugin-store";

import { assertUniqueConnection } from "@/shared/lib/connection-identity";

import type {
  ConnectionProfile,
  ConnectResult,
  DataPage,
  ErDiagramSchema,
  ObjectMeta,
  QueryResult,
  SshTunnelConfig,
  TableRules,
  TableSchema,
} from "../types/models";

let connectionSaveQueue: Promise<void> = Promise.resolve();

export interface ConnectionTestRequest {
  dbType: "postgres" | "mysql" | "sqlite";
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  sqlitePath?: string;
  ssh?: SshTunnelConfig;
  sshPassword?: string;
  connectionId?: string;
  persistSshTunnel?: boolean;
}

export interface ListDatabasesRequest extends ConnectionTestRequest {}

export async function listConnections(): Promise<ConnectionProfile[]> {
  const store = await load("connections.json");
  return (await store.get<ConnectionProfile[]>("profiles")) ?? [];
}

export async function testConnectionFields(request: ConnectionTestRequest): Promise<string> {
  return invoke("test_connection", { request });
}

export async function createSqliteDatabase(path: string): Promise<void> {
  return invoke("create_sqlite_database", { path });
}

export async function writeJsonFile(path: string, contents: string): Promise<string> {
  return invoke("write_json_file", { path, contents });
}

function connectionRequestForProfile(
  profile: ConnectionProfile,
  database?: string,
): ConnectionTestRequest {
  if (profile.connect_mode.type === "connection_string") {
    return {
      dbType: profile.db_type,
      password: profile.password,
      sqlitePath: profile.connect_mode.value,
    };
  }

  return {
    dbType: profile.db_type,
    host: profile.connect_mode.host,
    port: profile.connect_mode.port,
    database: database ?? profile.connect_mode.database,
    username: profile.connect_mode.username,
    password: profile.password,
    ssh: profile.ssh_tunnel ?? undefined,
    connectionId: profile.id,
    persistSshTunnel: true,
  };
}

export async function testSavedConnection(profile: ConnectionProfile): Promise<string> {
  if (profile.connect_mode.type === "connection_string" && profile.db_type !== "sqlite") {
    throw new Error("Connection strings are only supported for SQLite connections.");
  }

  return testConnectionFields(connectionRequestForProfile(profile));
}

export async function listDatabases(request: ListDatabasesRequest): Promise<string[]> {
  return invoke("list_databases", { request });
}

export function saveConnection(
  profile: ConnectionProfile,
  mode: "create" | "update",
): Promise<void> {
  const saveOperation = connectionSaveQueue.then(async () => {
    const store = await load("connections.json");
    const profiles = (await store.get<ConnectionProfile[]>("profiles")) ?? [];
    assertUniqueConnection(profiles, profile, mode);
    const nextProfiles =
      mode === "update" && profiles.some((item) => item.id === profile.id)
        ? profiles.map((item) => (item.id === profile.id ? profile : item))
        : [...profiles, profile];

    await store.set("profiles", nextProfiles);
    await store.save();
  });

  connectionSaveQueue = saveOperation.catch(() => undefined);
  return saveOperation;
}

export async function connect(id: string): Promise<ConnectResult> {
  return invoke("connect", { id });
}

export async function disconnect(id: string): Promise<void> {
  return invoke("disconnect", { id });
}

export async function closeSshTunnel(connectionId: string): Promise<void> {
  return invoke("close_ssh_tunnel", { connectionId });
}

export async function storeSshPassword(credentialRef: string, password: string): Promise<void> {
  return invoke("store_ssh_password", { credentialRef, password });
}

export async function deleteSshPassword(credentialRef: string): Promise<void> {
  return invoke("delete_ssh_password", { credentialRef });
}

export async function listTables(id: string): Promise<ObjectMeta[]> {
  return invoke("list_tables", { id });
}

export async function listViews(id: string): Promise<ObjectMeta[]> {
  return invoke("list_views", { id });
}

export async function listFunctions(id: string): Promise<ObjectMeta[]> {
  return invoke("list_functions", { id });
}

export async function listOtherObjects(id: string): Promise<ObjectMeta[]> {
  return invoke("list_other_objects", { id });
}

export async function listSchemaObjects(
  profile: ConnectionProfile,
  database?: string,
): Promise<ObjectMeta[]> {
  const request = connectionRequestForProfile(profile, database);

  return invoke("list_schema_objects", { request });
}

export async function getRoutineDefinition(
  profile: ConnectionProfile,
  routine: Pick<ObjectMeta, "name" | "object_type" | "signature">,
): Promise<string> {
  const request = connectionRequestForProfile(profile);

  return invoke("get_routine_definition", {
    request: {
      request,
      routineName: routine.name,
      routineType: routine.object_type,
      signature: routine.signature ?? routine.name,
    },
  });
}

export interface SidebarTableMetadata {
  columns: TableSchema["columns"];
  foreignKeys: { name: string; column: string; referencedTable: string; referencedColumn: string }[];
  indexes: { name: string; column: string; isPrimary: boolean; isUnique: boolean }[];
}

export async function getSidebarTableMetadata(
  profile: ConnectionProfile,
  table: string,
  schema?: string,
  database?: string,
): Promise<SidebarTableMetadata> {
  const request = connectionRequestForProfile(profile, database);
  return invoke("get_sidebar_table_metadata", { request: { request, table, schema } });
}

export async function getTableSchema(
  profile: ConnectionProfile,
  table: string,
  schema?: string,
  database?: string,
): Promise<TableSchema> {
  const request = connectionRequestForProfile(profile, database);

  return invoke("get_table_schema", { request: { request, table, schema } });
}

export async function getErDiagram(
  profile: ConnectionProfile,
  database?: string,
): Promise<ErDiagramSchema> {
  const request = connectionRequestForProfile(profile, database);
  return invoke("get_er_diagram", { request });
}

export async function getTableRules(id: string, table: string): Promise<TableRules> {
  return invoke("get_table_rules", { id, table });
}

export async function getTableData(
  profile: ConnectionProfile,
  table: string,
  page: number,
  pageSize: number,
  sort?: string,
  filter?: string,
  schema?: string,
): Promise<DataPage> {
  const request = connectionRequestForProfile(profile);

  return invoke("get_table_data", {
    request: { request, table, schema, page, pageSize, sort, filter },
  });
}

export async function deleteRecords(
  profile: ConnectionProfile,
  table: string,
  schema: string | undefined,
  pkMaps: Record<string, unknown>[],
): Promise<number> {
  const request = connectionRequestForProfile(profile);

  return invoke("delete_records", { request: { request, table, schema, pkMaps } });
}

export async function runQuery(profile: ConnectionProfile, sql: string): Promise<QueryResult> {
  const request = connectionRequestForProfile(profile);

  return invoke("run_query", { request: { request, sql } });
}

export type SshConfigHost = {
  alias: string;
  hostname: string;
};

export async function listSshConfigHosts(): Promise<SshConfigHost[]> {
  return invoke<SshConfigHost[]>("list_ssh_config_hosts");
}

type LocalFont = { family: string };
type LocalFontWindow = Window & {
  queryLocalFonts?: () => Promise<LocalFont[]>;
};

let systemFontsRequest: Promise<string[]> | undefined;

export function listSystemFonts(): Promise<string[]> {
  // Retain successful discovery for this app session and share pending requests.
  systemFontsRequest ??= fetchSystemFonts().catch((error: unknown) => {
    systemFontsRequest = undefined;
    throw error;
  });
  return systemFontsRequest;
}

export function preloadSystemFonts(): void {
  // Browser font access can require a user gesture; only warm native discovery.
  if (isTauri()) {
    // A failed preload must not block startup; Settings can retry later.
    void listSystemFonts().catch(() => undefined);
  }
}

async function fetchSystemFonts(): Promise<string[]> {
  try {
    return await invoke<string[]>("list_system_fonts");
  } catch (error) {
    const queryLocalFonts = (window as LocalFontWindow).queryLocalFonts;
    if (!queryLocalFonts) {
      throw error;
    }

    const fonts = await queryLocalFonts();
    return [...new Set(fonts.map((font) => font.family))].sort((a, b) => a.localeCompare(b));
  }
}
