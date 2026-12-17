// Mesmo critério do relatório original: só severidade 4 ou superior.
export const MIN_SEVERITY = 4;

export const STEPS = [
  { title: 'Atualização', short: 'Escolher servidores' },
  { title: 'Reinício', short: 'Confirmar reinícios' },
  { title: 'Snapshots', short: 'Decidir backups' },
  { title: 'Fechamento', short: 'Concluir workflow' },
];

const VULNS = [
  { qid: 91001, title: 'Atualização cumulativa de segurança pendente', sev: 5 },
  { qid: 91002, title: 'Execução remota de código no serviço SMB', sev: 5 },
  { qid: 91003, title: 'Elevação de privilégio no kernel', sev: 4 },
  { qid: 91004, title: 'Biblioteca OpenSSL desatualizada', sev: 4 },
  { qid: 91005, title: 'Protocolo TLS 1.0 habilitado', sev: 3 },
  { qid: 91006, title: 'Driver de rede com atualização pendente', sev: 3 },
];

const RAW = [
  ['srv-app-01', 'Windows Server 2022', [0, 1, 2], true],
  ['srv-app-02', 'Windows Server 2022', [0, 2, 3], true],
  ['srv-db-01', 'Windows Server 2019', [0, 1, 4], true],
  ['srv-db-02', 'Windows Server 2019', [0, 3], false],
  ['srv-file-01', 'Windows Server 2019', [0, 1, 5], true],
  ['srv-ad-01', 'Windows Server 2022', [0, 2], true],
  ['srv-web-01', 'Ubuntu 22.04 LTS', [0, 3, 4], true],
  ['srv-web-02', 'Ubuntu 22.04 LTS', [0, 3, 5], false],
  ['srv-mail-01', 'Ubuntu 20.04 LTS', [0, 3, 4, 5], false],
  ['srv-mon-01', 'Ubuntu 22.04 LTS', [0, 5], false],
];

export const HOSTS = RAW.map(([name, os, vulnIdx, reboot], i) => ({
  id: `h${i + 1}`,
  name,
  os,
  ip: `192.0.2.${10 + i}`,
  reboot,
  vulns: vulnIdx
    .map(v => VULNS[v])
    .filter(v => v.sev >= MIN_SEVERITY),
  snapshot: {
    id: 200 + i,
    name: `pre-update-${String(i + 1).padStart(2, '0')}`,
    created: `2026-12-14T02:${String(i * 3).padStart(2, '0')}:00-03:00`,
  },
}));
