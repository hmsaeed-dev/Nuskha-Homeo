import { execFileSync } from 'node:child_process';
import { loadLocalEnv } from '../../src/db/loadEnv';

// Explicit opt-in for the default local Windows instance when TCP is unavailable.
export function localCounts(query: string, payload?: object): Record<string,number> {
  loadLocalEnv();
  if (!['localhost','127.0.0.1'].includes(process.env.DB_HOST || '127.0.0.1') ||
      (process.env.DB_PORT || '1433') !== '1433') throw Error('Expected local default SQL Server');
  const script = `
    $ErrorActionPreference = 'Stop'
    $config = New-Object System.Data.SqlClient.SqlConnectionStringBuilder
    $config['Data Source'] = 'lpc:.'
    $config['Initial Catalog'] = $env:DB_NAME
    $config['User ID'] = $env:DB_USER
    $config['Password'] = $env:DB_PASSWORD
    $conn = New-Object System.Data.SqlClient.SqlConnection($config.ConnectionString)
    try {
      $conn.Open()
      $command = $conn.CreateCommand()
      [Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
      $json = [Console]::In.ReadLine()
      if ($json) {
        $command.CommandTimeout = 300
        $command.Parameters.Add('@payload',[Data.SqlDbType]::NVarChar,-1).Value = $json
      }
      $command.CommandText = [Console]::In.ReadToEnd()
      $reader = $command.ExecuteReader()
      if (!$reader.Read()) { throw 'Missing counts' }
      $counts = @{}
      for ($i=0; $i -lt $reader.FieldCount; $i++) {
        $counts[$reader.GetName($i)] = $reader.GetInt32($i)
      }
      $counts | ConvertTo-Json -Compress
    } finally { $conn.Dispose() }
  `;
  return JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
    {input:(payload ? JSON.stringify(payload) : '') + '\n' + query,encoding:'utf8',windowsHide:true}));
}

