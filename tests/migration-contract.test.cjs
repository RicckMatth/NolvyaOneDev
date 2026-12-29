const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// Contract checks only. This test never connects to PostgreSQL or runs SQL.
const sql=fs.readFileSync(path.join(__dirname,'../supabase/migrations/202612280001_project_versions.sql'),'utf8');
test('migração exige versão em updates e deletes e restringe escrita direta',()=>{
 assert.match(sql,/version = p_expected_version/g);
 assert.match(sql,/on conflict \(user_id, project_id\) do nothing/i);
 assert.match(sql,/revoke all on table public\.nolvya_projects from public, anon, authenticated/i);
 assert.match(sql,/grant select on table public\.nolvya_projects to authenticated/i);
 assert.match(sql,/before update on public\.nolvya_projects/i);
});
test('RPC verifica identidade e habilitação e fixa search_path',()=>{
 assert.match(sql,/security definer/i);assert.match(sql,/set search_path = ''/i);
 assert.match(sql,/caller uuid := auth\.uid\(\)/i);
 assert.match(sql,/e\.user_id = caller and e\.cloud_storage_enabled is true/i);
 assert.match(sql,/grant execute on function public\.nolvya_write_project\(text, jsonb, uuid, boolean\)\s+to authenticated/i);
});
