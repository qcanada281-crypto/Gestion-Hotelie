// Isolated FTPS protocol laboratory using a disposable copy of the uploader.
// Only loopback sockets and an OS temporary directory are used.
const net = require('net');
const tls = require('tls');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync, execFile } = require('child_process');
const { promisify } = require('util');
const exec = promisify(execFile);
const traceCommands = ['AUTH', 'USER', 'PASS', 'PBSZ', 'PROT', 'TYPE', 'OPTS', 'RNFR', 'RNTO',
  'DELE', 'PWD', 'CWD', 'SYST', 'FEAT', 'EPSV', 'PASV', 'STOR', 'RETR', 'NLST', 'LIST', 'SIZE', 'QUIT'];

function pinLoopbackKey(source, pin) {
  return source.replace('--ssl-reqd', '--ssl-reqd --insecure --pinnedpubkey sha256//' + pin);
}

async function testFileBatch(fixture, port, pin, files) {
  const batchFiles = ['api/mia_electricity_meters.php', 'public/assets/js/electricity-meters.js',
    'public/assets/js/electricity-meters-phase2.js'];
  for (const file of batchFiles) {
    fs.mkdirSync(path.dirname(path.join(fixture, file)), { recursive: true });
    fs.writeFileSync(path.join(fixture, file), 'fixture ' + file);
    files.set(path.basename(file), Buffer.from('old'));
  }
  const scripts = path.join(fixture, 'scripts/deploy');
  const wrapper = 'upload-electricity-fixes.ps1';
  fs.copyFileSync(path.join(__dirname, wrapper), path.join(scripts, wrapper));
  const endpoint = '127.0.0.1:' + port;
  const batch = fs.readFileSync(path.join(__dirname, 'publish-file-set.ps1'), 'utf8');
  const source = pinLoopbackKey(batch.replace('ftpupload.net', endpoint), pin);
  if (source.includes('ftpupload.net') || !source.includes(endpoint)) throw Error('Batch test isolation failed');
  fs.writeFileSync(path.join(scripts, 'publish-file-set.ps1'), source);
  const harness = path.join(scripts, 'run-batch.ps1');
  fs.writeFileSync(harness, `
    $ErrorActionPreference = 'Stop'
    function Read-Host([string]$Prompt, [switch]$AsSecureString) {
      if ($AsSecureString) {
        $value = New-Object Security.SecureString
        foreach ($character in [Guid]::NewGuid().ToString('N').ToCharArray()) { $value.AppendChar($character) }
        return $value
      }
      if ($Prompt -like 'Type DEPLOY*') { return 'DEPLOY' }
      return 'fixture'
    }
    & (Join-Path $PSScriptRoot '${wrapper}') -FtpHost '${endpoint}'
  `);
  await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', harness], { timeout: 45000 });
  for (const file of batchFiles) {
    if (files.get(path.basename(file)).toString() !== 'fixture ' + file) throw Error('File batch mismatch: ' + file);
  }
  console.log('PASS: fixed file list, staged upload and verified replacement on loopback.');
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-ftps-test-'));
  const key = path.join(dir, 'server.key');
  const cert = path.join(dir, 'server.crt');
  const gitOpenSSL = 'D:\\Git\\usr\\bin\\openssl.exe';
  const openssl = fs.existsSync(gitOpenSSL) ? gitOpenSSL : 'openssl';
  execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key,
    '-out', cert, '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore' });
  // Windows FtpWebRequest can reset the data socket on close with newer TLS.
  // Limit only the fixture server. Never accept a reset as a completed upload.
  const context = tls.createSecureContext({ maxVersion: 'TLSv1.2', key: fs.readFileSync(key), cert: fs.readFileSync(cert) });
  const files = new Map([['test.txt', Buffer.from('original test content')]]);
  const writes = [];
  let interrupt = false, denyRename = false;
  const renames = [];
  let server;
  const children = new Set();
  const passiveServers = new Set();
  const passiveSockets = new Set();

  server = net.createServer(socket => {
    let control = socket;
    let buffer = '';
    let passive;
    let dataSocket;
    let pending, target, renameFrom;
    const send = text => control.write(text + '\r\n');
    function closeData() { if (dataSocket) dataSocket.destroy(); if (passive) passive.close(); dataSocket = null; passive = null; }
    function transfer() {
      if (!pending || !dataSocket) return;
      const command = pending; pending = null;
      if (command === 'RETR' || command === 'NLST') { dataSocket.end(command === 'NLST' ? [...files.keys()].join('\r\n') + '\r\n' : files.get(target)); dataSocket.on('close', () => { send('226 Transfer complete'); closeData(); }); }
      else {
        writes.push(target);
        const chunks = []; let failed = false;
        dataSocket.once('error', () => {
          if (failed) return;
          failed = true;
          send('426 Data connection failed');
          closeData();
        });
        dataSocket.on('data', chunk => {
          if (process.env.MIA_TEST_FTPS_TRACE === '1') console.error(`LAB DATA: ${chunk.length} bytes`);
          chunks.push(chunk);
          if ((interrupt === true || interrupt === target || interrupt === path.extname(target)) && !failed) { failed = true; files.set(target, Buffer.from('partial')); dataSocket.destroy(); send('426 Transfer interrupted'); closeData(); }
        });
        dataSocket.on('end', () => { if (process.env.MIA_TEST_FTPS_TRACE === '1') console.error('LAB DATA: end'); if (!failed) { files.set(target, Buffer.concat(chunks)); send('226 Transfer complete'); closeData(); } });
      }
    }
    function parse(chunk) {
      buffer += chunk.toString('utf8');
      for (;;) {
        const end = buffer.indexOf('\r\n'); if (end < 0) break;
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        const cmd = line.split(' ')[0].toUpperCase();
        if (process.env.MIA_TEST_FTPS_TRACE === '1') {
          const name = traceCommands.find(known => known === cmd);
          console.error('LAB FTP:', name ?? 'UNKNOWN');
        }
        if (cmd === 'AUTH') {
          send('234 Proceed with TLS'); control.removeListener('data', parse);
          control = new tls.TLSSocket(socket, { isServer: true, secureContext: context });
          control.on('error', () => {}); control.on('data', parse);
        } else if (cmd === 'USER') send('331 Password required');
        else if (cmd === 'PASS') send('230 Logged in');
        else if (cmd === 'PBSZ' || cmd === 'PROT' || cmd === 'TYPE' || cmd === 'OPTS') send('200 OK');
        else if (cmd === 'RNFR') {
          renameFrom = path.posix.basename(line.slice(5));
          send(files.has(renameFrom) ? '350 Ready' : '550 Missing');
        } else if (cmd === 'RNTO') {
          const dest = path.posix.basename(line.slice(5));
          if (denyRename || !renameFrom || !files.has(dest)) { send('550 Rename denied'); continue; }
          renames.push(dest);
          files.set(dest, files.get(renameFrom)); files.delete(renameFrom);
          send('250 Renamed');
        } else if (cmd === 'DELE') {
          const key = path.posix.basename(line.slice(5));
          if (!key.startsWith('mia-stage-')) throw Error('Unsafe deletion');
          files.delete(key); send('250 Deleted');
        } else if (cmd === 'PWD') send('257 "/"');
        else if (cmd === 'CWD') send('250 Directory changed');
        else if (cmd === 'SYST') send('215 UNIX Type: L8');
        else if (cmd === 'FEAT') send('211 End');
        else if (cmd === 'EPSV' || cmd === 'PASV') {
          passive = net.createServer(ds => {
            passiveSockets.add(ds); ds.on('close', () => passiveSockets.delete(ds));
            dataSocket = new tls.TLSSocket(ds, { isServer: true, secureContext: context });
            dataSocket.on('error', err => { if (process.env.MIA_TEST_FTPS_TRACE === '1') console.error(err.message); });
            dataSocket.on('secure', transfer);
          });
          passiveServers.add(passive); passive.on('close', () => passiveServers.delete(passive));
          passive.listen(0, '127.0.0.1', () => {
            const p = passive.address().port;
            send(cmd === 'EPSV' ? `229 Entering Extended Passive Mode (|||${p}|)` : `227 Entering Passive Mode (127,0,0,1,${p >> 8},${p & 255})`);
          });
        } else if (cmd === 'LIST') {
          pending = 'NLST'; send('150 Opening data connection'); transfer();
        } else if (cmd === 'STOR' || cmd === 'RETR' || cmd === 'NLST') {
          target = path.posix.basename(line.slice(cmd.length + 1));
          if (cmd !== 'NLST' && !files.has(target) && !(cmd === 'STOR' && /^mia-stage-[a-f0-9]{32}\./.test(target))) { send('550 Unknown file'); continue; }
          pending = cmd; send('150 Opening data connection'); transfer();
        }
        else if (cmd === 'SIZE') send(`213 ${files.get(path.posix.basename(line.slice(5))).length}`);
        else if (cmd === 'QUIT') { send('221 Bye'); control.end(); }
        else send('502 Not implemented');
      }
    }
    children.add(socket); socket.on('close', () => { children.delete(socket); closeData(); });
    control.on('data', parse); control.on('error', () => {}); send('220 Local FTPS test only');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  async function ftpTransfer(mode, bytes, name = "test.txt") {
    let socket = net.connect(port, '127.0.0.1');
    let buffer = '', queue = [], waiting;
    function parse(chunk) {
      buffer += chunk.toString(); let n;
      while ((n = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, n); buffer = buffer.slice(n + 2);
        if (waiting) { const resolve = waiting; waiting = null; resolve(line); } else queue.push(line);
      }
    }
    function reply() { return queue.length ? Promise.resolve(queue.shift()) : new Promise(resolve => { waiting = resolve; }); }
    async function command(text, prefix) { socket.write(text + '\r\n'); const line = await reply(); if (!line.startsWith(prefix)) throw new Error(`FTP ${text.split(' ')[0]} rejected: ${line}`); return line; }
    socket.on('data', parse); socket.on('error', () => {});
    await reply(); await command('AUTH TLS', '234'); socket.removeListener('data', parse);
    socket = tls.connect({ socket, ca: fs.readFileSync(cert), servername: 'localhost' });
    socket.on('data', parse); await new Promise((resolve, reject) => { socket.once('secureConnect', resolve); socket.once('error', reject); });
    try {
      await command('USER local-test', '331'); await command('PASS local-test', '230');
      await command('PBSZ 0', '200'); await command('PROT P', '200'); await command('TYPE I', '200');
      const epsv = await command('EPSV', '229'); const dataPort = Number(epsv.match(/\|\|\|(\d+)\|/)[1]);
      const data = tls.connect({ host: '127.0.0.1', port: dataPort, ca: fs.readFileSync(cert), servername: 'localhost' });
      await new Promise((resolve, reject) => { data.once('secureConnect', resolve); data.once('error', reject); });
      const chunks = []; data.on('data', chunk => chunks.push(chunk));
      const finished = new Promise(resolve => { data.on('end', resolve); data.on('close', resolve); data.on('error', resolve); });
      await command(`${mode} ${name}`, '150'); if (mode === 'STOR') data.end(bytes);
      await finished; const result = await reply();
      if (!result.startsWith('226')) throw new Error(`FTP transfer failed: ${result}`);
      await command('QUIT', '221'); return Buffer.concat(chunks);
    } finally { socket.destroy(); }
  }
  const get = () => ftpTransfer('RETR');
  const put = bytes => ftpTransfer('STOR', bytes);
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  function assert(ok, message) { if (!ok) throw new Error(message); }
  try {
    const backup = await get();
    assert(sha(backup) === sha(files.get('test.txt')), 'Backup mismatch');
    const input = path.join(dir, 'incoming.txt'); fs.writeFileSync(input, 'updated test content');
    await put(fs.readFileSync(input));
    assert(sha(await get()) === sha(fs.readFileSync(input)), 'Upload verification failed');
    interrupt = true;
    let failed = false;
    try { await put(fs.readFileSync(input)); } catch { failed = true; }
    assert(failed, 'Interrupted upload unexpectedly succeeded');
    interrupt = false;
    const backupFile = path.join(dir, 'backup.txt'); fs.writeFileSync(backupFile, backup);
    await put(fs.readFileSync(backupFile));
    assert(sha(await get()) === sha(backup), 'Restore verification failed');
    console.log('PASS: verified FTPS download, upload, simulated interruption, and explicit restore on loopback.');
    const ps = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'test-ftps-powershell.ps1'), '-Port', String(port), '-Certificate', cert];
    const psGet = async () => (await exec('powershell.exe', [...ps, '-Mode', 'Get'], { timeout: 20000 })).stdout.trim();
    const psPut = value => exec('powershell.exe', [...ps, '-Mode', 'Put', '-Value', value], { timeout: 20000 });
    assert(await psGet() === backup.toString(), 'PowerShell backup mismatch');
    await psPut('powershell new content');
    assert(await psGet() === 'powershell new content', 'PowerShell upload mismatch');
    interrupt = true; failed = false;
    try { await psPut('interrupted content'); } catch { failed = true; }
    assert(failed, 'PowerShell interrupted upload unexpectedly succeeded');
    interrupt = false; await psPut(backup.toString());
    assert(await psGet() === backup.toString(), 'PowerShell restore mismatch');
    console.log('PASS: FtpWebRequest upload, interruption and restore on loopback with pinned test certificate.');
    // Exercise a disposable copy of the actual deployment script. Only its
    // endpoint, credentials, reviewed fixture, confirmation and test certificate differ.
    const fixture = path.join(dir, 'fixture');
    for (const folder of ['public', 'api', 'app/Core', 'scripts/deploy', 'storage/deploy-local']) fs.mkdirSync(path.join(fixture, folder), { recursive: true });
    const source = fs.readFileSync(path.join(__dirname, 'prepare.ps1'), 'utf8');
    const certTest = fs.readFileSync(path.join(__dirname, 'test-ftps-powershell.ps1'), 'utf8');
    const pinStart = certTest.indexOf('$encoded =');
    const pinEnd = certTest.indexOf('[MiaLocalTestCertificate]::Install()') + '[MiaLocalTestCertificate]::Install()'.length;
    const pinCode = certTest.slice(pinStart, pinEnd).replaceAll('$Certificate', `'${cert.replaceAll("'", "''")}'`);
    let copy = source
      .replace("$credential = Get-Credential -Message 'InfinityFree FTP credentials (not MySQL credentials)'", "$secure = ConvertTo-SecureString 'local-test' -AsPlainText -Force; $credential = New-Object System.Management.Automation.PSCredential('local-test', $secure)")
      .replace("$ftpHost = 'ftpupload.net'", `$ftpHost = '127.0.0.1:${port}'`)
      .replace("$answer = Read-Host 'Type DEPLOY to confirm this exact list (anything else cancels)'", "$answer = 'DEPLOY'")
      .replace("    # FTP credentials are supplied interactively and are not written to disk.", `    ${pinCode}`);
    assert(!copy.includes('ftpupload.net') && copy.includes(`$ftpHost = '127.0.0.1:${port}'`) &&
      !copy.includes('Get-Credential') && !copy.includes('Read-Host'), 'Test isolation patch failed');
    fs.writeFileSync(path.join(fixture, 'scripts/deploy/prepare.ps1'), copy);
    fs.copyFileSync(path.join(__dirname, 'decision.ps1'), path.join(fixture, 'scripts/deploy/decision.ps1'));
    const stageSource = fs.readFileSync(path.join(__dirname, 'staged-ftps.ps1'), 'utf8');
    // Trust only the ephemeral public key on the loopback endpoint.
    const pub = new crypto.X509Certificate(fs.readFileSync(cert)).publicKey.export({type:'spki',format:'der'});
    const pin = crypto.createHash('sha256').update(pub).digest('base64');
    const labStage = pinLoopbackKey(stageSource, pin);
    fs.writeFileSync(path.join(fixture, 'scripts/deploy/staged-ftps.ps1'), labStage);
    const names = ['a.css', 'b.js', 'c.html'];
    files.clear();
    writes.length = 0;
    const original = {}, updated = {};
    for (const name of names) {
      const key = 'public/' + name;
      files.set(name, Buffer.from('old ' + name));
      const bytes = Buffer.from('new ' + name);
      fs.writeFileSync(path.join(fixture, key), bytes);
      original[key] = sha(files.get(name)).toUpperCase();
      updated[key] = sha(bytes).toUpperCase();
    }
    const reference = {version:1, createdUtc:new Date().toISOString(), host:`127.0.0.1:${port}`, remoteRoot:'/htdocs', local:original, remote:original};
    const referencePath = path.join(fixture, 'storage/deploy-local/remote-baseline.json');
    fs.writeFileSync(referencePath, JSON.stringify(reference));
    function checkState(expected) {
      const state = JSON.parse(fs.readFileSync(referencePath, 'utf8'));
      for (const [key, hash] of Object.entries(expected)) {
        assert(state.local[key] === hash && state.remote[key] === hash, 'Reference mismatch: ' + key);
      }
    }
    const id = 'cd49ad03b8194c28b78e94ef72cb1232';
    const approved = path.join(fixture, 'storage/deploy-local/prepared', id);
    fs.mkdirSync(approved, {recursive:true});
    fs.writeFileSync(path.join(approved,'manifest.json'), JSON.stringify({
      version:1, host:reference.host, remoteRoot:reference.remoteRoot,
      files:Object.keys(original).map(path => ({path,localHash:updated[path],remoteHash:original[path]}))
    }));
    const deployArgs = ['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(fixture,'scripts/deploy/prepare.ps1'),'-Action','RemoteDeploy','-PreparedId',id];
    interrupt = '.js';
    let failure;
    try { await exec('powershell.exe', deployArgs, {timeout:45000}); }
    catch (error) { failure = error; }
    finally { interrupt = false; }
    assert(failure && !failure.killed && failure.stdout.includes('UPLOAD FAILED OR STATUS UNKNOWN: public/b.js'),
      'Expected interruption on second upload. ' + (failure?.message || ''));
    assert(writes.length === 2 && writes.every(k => k.startsWith('mia-stage-')) && renames.join() === 'a.css' &&
      files.size === 3 && sha(files.get('b.js')).toUpperCase() === original['public/b.js'], 'Batch did not stop on interruption');
    assert(sha(files.get('a.css')).toUpperCase() === updated['public/a.css'] &&
      sha(files.get('c.html')).toUpperCase() === original['public/c.html'], 'Unexpected partial deployment');
    checkState({...original, 'public/a.css': updated['public/a.css']});
    const prepared = path.join(fixture, 'storage/deploy-local/prepared');
    const runs = fs.readdirSync(prepared).filter(name => name !== id);
    assert(runs.length === 1, 'Expected one recovery directory');
    const run = path.join(prepared, runs[0]);
    for (const name of [...names].reverse()) {
      const key = 'public/' + name;
      const saved = fs.readFileSync(path.join(run, 'backup', key));
      assert(sha(saved).toUpperCase() === original[key], 'Recovery backup mismatch: ' + key);
      if (renames.includes(name)) await ftpTransfer('STOR', saved, name);
      assert((await ftpTransfer('RETR', null, name)).equals(saved), 'Recovery failed: ' + key);
    }
    assert(writes.length === 3 && writes[2] === 'a.css', 'Recovery touched an unexpected file');
    fs.copyFileSync(path.join(run, 'initial-baseline.json'), referencePath);
    checkState(original);
    console.log('PASS: second upload interrupted, third untouched, backups and original reference restored.');
    writes.length = 0;
    const localFile = path.join(fixture, 'public/a.css');
    const reviewedBytes = fs.readFileSync(localFile);
    fs.writeFileSync(localFile, 'unreviewed');
    let blocked = false;
    try { await exec('powershell.exe', deployArgs, {timeout:45000}); }
    catch (error) { blocked = error.stderr.includes('Unreviewed change'); }
    assert(blocked && !writes.length, 'Unreviewed content was not blocked');
    fs.writeFileSync(localFile, reviewedBytes);
    console.log('PASS: changed content blocked before upload.');
    denyRename = true;
    let denied = false;
    try { await exec('powershell.exe', deployArgs, {timeout:45000}); }
    catch (error) { denied = error.stdout.includes('UPLOAD FAILED OR STATUS UNKNOWN'); }
    denyRename = false;
    assert(denied && files.size === 3 && writes.length === 1 && writes[0].startsWith('mia-stage-') &&
      sha(files.get('a.css')).toUpperCase() === original['public/a.css'], 'Rename refusal damaged destination');
    checkState(original);
    console.log('PASS: refused rename left original untouched and cleaned up staging.');
    writes.length = 0;
    renames.length = 0;
    const priorRuns = fs.readdirSync(prepared);
    const completed = await exec('powershell.exe', deployArgs.slice(0,-2), {timeout:45000});
    assert(renames.join() === names.join() && writes.every(n => n.startsWith('mia-stage-')) && files.size === 3, 'Expected three uploads on retry');
    for (const name of names) {
      const key = 'public/' + name;
      assert(completed.stdout.includes('Verified: ' + key) && sha(files.get(name)).toUpperCase() === updated[key], 'Retry failed: ' + key);
    }
    checkState(updated);
    const retry = fs.readdirSync(prepared).find(id => !priorRuns.includes(id));
    assert(fs.readFileSync(path.join(prepared, retry, 'initial-baseline.json'), 'utf8') === JSON.stringify(reference),
      'Initial reference lost after multiple successful uploads');
    console.log('PASS: deployment retry verified all three files and updated both sets of hashes.');
    await testFileBatch(fixture, port, pin, files);
    console.log('InfinityFree was not contacted.');
  } finally {
    for (const s of children) s.destroy();
    for (const s of passiveSockets) s.destroy();
    for (const p of passiveServers) p.close();
    await new Promise(resolve => server.close(resolve));
    // Temporary files are left in the OS temp directory for inspection.
    console.log(`Temporary lab directory: ${dir}`);
  }
}
main().catch(error => { console.error('FTPS lab failed:', error.message, error.stdout || ''); process.exitCode = 1; });
