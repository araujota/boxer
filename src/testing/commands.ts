export function buildTestinfraCommand(
  testPath: string,
  options?: { host?: string; extraArgs?: string[] }
): string {
  const host = options?.host ?? "localhost";
  const extra = options?.extraArgs?.join(" ") ?? "";
  return `export PATH=/opt/boxer-venv/bin:$PATH && pytest -v --tb=short --no-header --hosts='${host}' '${testPath}'${extra ? ` ${extra}` : ""}`;
}

export function buildBeakerlibCommand(
  testPath: string,
  options?: { extraArgs?: string[] }
): string {
  const extra = options?.extraArgs?.join(" ") ?? "";
  return `bash '${testPath}'${extra ? ` ${extra}` : ""}`;
}

export function buildMoleculeCommand(
  projectDir: string,
  options?: { scenario?: string; phase?: string; extraArgs?: string[] }
): string {
  const scenario = options?.scenario ?? "default";
  const phase = options?.phase ?? "test";
  const extra = options?.extraArgs?.join(" ") ?? "";
  return `export PATH=/opt/boxer-venv/bin:$PATH && cd '${projectDir}' && molecule ${phase} -s ${scenario}${extra ? ` ${extra}` : ""}`;
}
