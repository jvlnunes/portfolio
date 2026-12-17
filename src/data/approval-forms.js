// Criterio do relatorio original: só severidade 4 ou superior.
export const MIN_SEVERITY = 4;

const V = {
  update:  { QID: 91001, Title: 'Atualização cumulativa de segurança pendente', Severity: 5, vuln_status: 'Active' },
  smb:     { QID: 91002, Title: 'Execução remota de código no serviço SMB', Severity: 5, vuln_status: 'Active' },
  kernel:  { QID: 91003, Title: 'Elevação de privilégio no kernel', Severity: 4, vuln_status: 'Active' },
  openssl: { QID: 91004, Title: 'Biblioteca OpenSSL desatualizada', Severity: 4, vuln_status: 'New' },
  tls:     { QID: 91005, Title: 'Protocolo TLS 1.0 habilitado', Severity: 3, vuln_status: 'Active' },
  cache:   { QID: 91006, Title: 'Serviço de cache acessível sem autenticação', Severity: 5, vuln_status: 'New' },
  agent:   { QID: 91007, Title: 'Agente de monitoramento com versão vulnerável', Severity: 4, vuln_status: 'Active' },
  driver:  { QID: 91008, Title: 'Driver de rede sem atualização', Severity: 3, vuln_status: 'New' },
  vcenter: { QID: 91009, Title: 'Vulnerabilidade no painel de virtualização', Severity: 5, vuln_status: 'Active' },
  ssh:     { QID: 91010, Title: 'Divulgação de informação no serviço SSH', Severity: 4, vuln_status: 'New' },
};

const RAW = [
  { name: 'srv-app-01',   os: 'Windows Server 2022',         type: 'server',  vulns: [V.update, V.smb, V.kernel, V.tls],     reboot: true },
  { name: 'srv-app-02',   os: 'Windows Server 2022',         type: 'server',  vulns: [V.update, V.kernel, V.openssl],        reboot: true },
  { name: 'srv-db-01',    os: 'Windows Server 2019',         type: 'server',  vulns: [V.update, V.smb, V.tls],               reboot: true },
  { name: 'srv-db-02',    os: 'Windows Server 2019',         type: 'server',  vulns: [V.update, V.openssl],                  reboot: false },
  { name: 'srv-file-01',  os: 'Windows Server 2019',         type: 'server',  vulns: [V.update, V.smb, V.driver],            reboot: true },
  { name: 'srv-ad-01',    os: 'Windows Server 2022',         type: 'server',  vulns: [V.kernel, V.update],                   reboot: true },
  { name: 'srv-web-01',   os: 'Ubuntu 22.04 LTS',            type: 'server',  vulns: [V.openssl, V.cache, V.tls],            reboot: true },
  { name: 'srv-web-02',   os: 'Ubuntu 22.04 LTS',            type: 'server',  vulns: [V.agent, V.driver],                    reboot: false },
  { name: 'srv-mail-01',  os: 'Ubuntu 20.04 LTS',            type: 'server',  vulns: [V.ssh, V.agent, V.cache],              reboot: false },
  { name: 'vcenter-01',   os: 'VMware vCenter Server 7.0.3', type: 'vcenter', vulns: [V.vcenter, V.ssh],                     reboot: false },
];

const REBOOT_RESULT = {
  'srv-app-01': 'ok',
  'srv-app-02': 'failed',
  'srv-db-01': 'ok',
  'srv-file-01': 'ok',
  'srv-ad-01': 'ok',
  'srv-web-01': 'failed',
};

export const HOSTS = RAW.map((r, i) => ({
  id: `h${i + 1}`,
  name: r.name,
  ip: `192.0.2.${10 + i}`,
  os: r.os,
  type: r.type,
  reboot_required: r.reboot,
  reboot_result: r.reboot ? (REBOOT_RESULT[r.name] ?? 'ok') : 'none',
  services: r.reboot
    ? (REBOOT_RESULT[r.name] === 'failed'
        ? [{ name: 'Serviço de aplicação', ok: false }, { name: 'Banco de dados', ok: true }]
        : [{ name: 'Serviço de aplicação', ok: true }, { name: 'Banco de dados', ok: true }])
    : [],
  active_vulnerabilities: r.vulns,
  snapshot: {
    id: 200 + i,
    name: `pre-update-${String(i + 1).padStart(2, '0')}`,
    created: `2026-12-14T02:${String(i * 3).padStart(2, '0')}:00-03:00`,
  },
}));

export const relevantVulns = (host) =>
  host.active_vulnerabilities.filter((v) => v.Severity >= MIN_SEVERITY);
