import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const environment={...process.env};
// Tests supply their own configuration files.
delete environment.MZ_HUD_CONFIG_FILE;
const files=fs.readdirSync(path.join(root,'test')).filter(file=>file.endsWith('.test.mjs')).map(file=>path.join('test',file));
const result=spawnSync(process.execPath,['--test','--test-concurrency=1',...process.argv.slice(2),...files],{cwd:root,env:environment,stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
