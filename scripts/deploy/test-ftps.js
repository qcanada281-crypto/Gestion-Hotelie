// Isolated FTPS protocol laboratory. It does not import or run the production uploader.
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

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-ftps-test-'));
  const key = path.join(dir, 'server.key');
  const cert = path.join(dir, 'server.crt');
  const openssl = 'D:\\Git\\usr\\bin\\openssl.exe';
  execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key,
    '-out', cert, '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1'], { stdio: 'ignore' });
  const context = tls.createSecureContext({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) });
  let remote = Buffer.from('original test content');
  let interrupt = false;
  let server;
  const children = new Set();
  const passiveServers = new Set();
  const passiveSockets = new Set();

  server = net.createServer(socket => {
    let control = socket;
    let buffer = '';
    let passive;
    let dataSocket;
    let pending;
    const send = text => control.write(text + '\r\n');
    function closeData() { if (dataSocket) dataSocket.destroy(); if (passive) passive.close(); dataSocket = null; passive = null; }
    function transfer() {
      if (!pending || !dataSocket) return;
      const command = pending; pending = null;
      if (command === 'RETR' || command === 'NLST') { dataSocket.end(command === 'NLST' ? 'test.css\r\n' : remote); dataSocket.on('close', () => { send('226 Transfer complete'); closeData(); }); }
      else {
        const chunks = []; let failed = false;
        dataSocket.on('data', chunk => {
          if (process.env.MIA_TEST_FTPS_TRACE === '1') console.error(`LAB DATA: ${chunk.length} bytes`);
          chunks.push(chunk);
          if (interrupt && !failed) { failed = true; remote = Buffer.from('partial'); dataSocket.destroy(); send('426 Transfer interrupted'); closeData(); }
        });
        dataSocket.on('end', () => { if (process.env.MIA_TEST_FTPS_TRACE === '1') console.error('LAB DATA: end'); if (!failed) { remote = Buffer.concat(chunks); send('226 Transfer complete'); closeData(); } });
      }
    }
    function parse(chunk) {
      buffer += chunk.toString('utf8');
      for (;;) {
        const end = buffer.indexOf('\r\n'); if (end < 0) break;
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        const cmd = line.split(' ')[0].toUpperCase();
        if (process.env.MIA_TEST_FTPS_TRACE === '1') console.error(`LAB FTP: ${cmd}`);
        if (cmd === 'AUTH') {
          send('234 Proceed with TLS'); control.removeListener('data', parse);
          control = new tls.TLSSocket(socket, { isServer: true, secureContext: context });
          control.on('error', () => {}); control.on('data', parse);
        } else if (cmd === 'USER') send('331 Password required');
        else if (cmd === 'PASS') send('230 Logged in');
        else if (cmd === 'PBSZ' || cmd === 'PROT' || cmd === 'TYPE' || cmd === 'OPTS') send('200 OK');
        else if (cmd === 'PWD') send('257 "/"');
        else if (cmd === 'CWD') send('250 Directory changed');
        else if (cmd === 'SYST') send('215 UNIX Type: L8');
        else if (cmd === 'FEAT') send('211 End');
        else if (cmd === 'EPSV' || cmd === 'PASV') {
          passive = net.createServer(ds => {
            passiveSockets.add(ds); ds.on('close', () => passiveSockets.delete(ds));
            dataSocket = new tls.TLSSocket(ds, { isServer: true, secureContext: context });
            dataSocket.on('error', () => {}); dataSocket.on('secure', transfer);
          });
          passiveServers.add(passive); passive.on('close', () => passiveServers.delete(passive));
          passive.listen(0, '127.0.0.1', () => {
            const p = passive.address().port;
            send(cmd === 'EPSV' ? `229 Entering Extended Passive Mode (|||${p}|)` : `227 Entering Passive Mode (127,0,0,1,${p >> 8},${p & 255})`);
          });
        } else if (cmd === 'STOR' || cmd === 'RETR' || cmd === 'NLST') { pending = cmd; send('150 Opening data connection'); transfer(); }
        else if (cmd === 'SIZE') send(`213 ${remote.length}`);
        else if (cmd === 'QUIT') { send('221 Bye'); control.end(); }
        else send('502 Not implemented');
      }
    }
    children.add(socket); socket.on('close', () => { children.delete(socket); closeData(); });
    control.on('data', parse); control.on('error', () => {}); send('220 Local FTPS test only');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  async function ftpTransfer(mode, bytes) {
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
      await command(`${mode} test.txt`, '150'); if (mode === 'STOR') data.end(bytes);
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
    assert(sha(backup) === sha(remote), 'Backup mismatch');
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
    // endpoint, credentials, confirmation, and test certificate handling differ.
    const fixture = path.join(dir, 'fixture');
    for (const folder of ['public', 'api', 'app/Core', 'scripts/deploy', 'storage/deploy-local']) fs.mkdirSync(path.join(fixture, folder), { recursive: true });
    const source = fs.readFileSync(path.join(__dirname, 'prepare.ps1'), 'utf8');
    const certTest = fs.readFileSync(path.join(__dirname, 'test-ftps-powershell.ps1'), 'utf8');
    const pinStart = certTest.indexOf('$encoded =');
    const pinEnd = certTest.indexOf('[MiaLocalTestCertificate]::Install()') + '[MiaLocalTestCertificate]::Install()'.length;
    const pinCode = certTest.slice(pinStart, pinEnd).replaceAll('$Certificate', `'${cert.replaceAll("'", "''")}'`);
    let copy = source
      .replace("if ($deploy) { throw 'Upload is disabled until integration and recovery tests are complete. No files were changed.' }", '')
      .replace("$credential = Get-Credential -Message 'InfinityFree FTP credentials (not MySQL credentials)'", "$secure = ConvertTo-SecureString 'local-test' -AsPlainText -Force; $credential = New-Object System.Management.Automation.PSCredential('local-test', $secure)")
      .replace("$ftpHost = 'ftpupload.net'", `$ftpHost = '127.0.0.1:${port}'`)
      .replace("$answer = Read-Host 'Type DEPLOY to confirm this exact list (anything else cancels)'", "$answer = 'DEPLOY'")
      .replace("    # FTP credentials are supplied interactively and are not written to disk.", `    ${pinCode}`);
    assert(copy !== source && !copy.includes("if ($deploy) { throw 'Upload is disabled"), 'Test isolation patch failed');
    fs.writeFileSync(path.join(fixture, 'scripts/deploy/prepare.ps1'), copy);
    fs.copyFileSync(path.join(__dirname, 'decision.ps1'), path.join(fixture, 'scripts/deploy/decision.ps1'));
    const fileName = 'public/test.css'; const before = Buffer.from('old test content'); const after = Buffer.from('new test content');
    remote = Buffer.from(before); fs.writeFileSync(path.join(fixture, fileName), after);
    const reference = {version:1, createdUtc:new Date().toISOString(), host:`127.0.0.1:${port}`, remoteRoot:'/htdocs', local:{[fileName]:sha(before).toUpperCase()}, remote:{[fileName]:sha(before).toUpperCase()}};
    const referencePath = path.join(fixture, 'storage/deploy-local/remote-baseline.json');
    fs.writeFileSync(referencePath, JSON.stringify(reference));
    const deployArgs = ['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(fixture,'scripts/deploy/prepare.ps1'),'-Action','RemoteDeploy'];
    const completed = await exec('powershell.exe', deployArgs, {timeout:30000});
    assert(completed.stdout.includes('Verified: public/test.css'), `Deploy verification missing: ${completed.stdout}`);
    assert(sha(remote) === sha(after), 'Deployment fixture did not upload correct content');
    const updated = JSON.parse(fs.readFileSync(referencePath, 'utf8'));
    assert(updated.local[fileName] === sha(after).toUpperCase() && updated.remote[fileName] === sha(after).toUpperCase(), 'Reference update mismatch');
    console.log('PASS: actual deployment script copy selected, backed up, uploaded, verified and updated reference on loopback.');
    console.log('The production script guard remains enabled; InfinityFree was not contacted.');
  } finally {
    for (const s of children) s.destroy();
    for (const s of passiveSockets) s.destroy();
    for (const p of passiveServers) p.close();
    await new Promise(resolve => server.close(resolve));
    // Temporary files are left in the OS temp directory for inspection.
    console.log(`Temporary lab directory: ${dir}`);
  }
}
main().catch(error => { console.error('FTPS lab failed:', error.message); process.exitCode = 1; });
