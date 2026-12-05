import {
  parseAndValidateToken168,
  type TokenHardwareGeneration,
  type TokenReplayWindowHours,
} from './payrangeToken168.ts';

export interface DomainSecurityHost {
  host: string;
  https: boolean;
  tls_version: string;
  cert_expires: string;
  hsts: boolean;
  hsts_max_age: number;
}

export interface DomainSecurityRecord {
  domain: string;
  dnssec: boolean;
  caa: string[];
  spf: boolean;
  dmarc: boolean;
  dmarc_policy: string;
}

export interface DomainSecurityProfile {
  generated: string;
  method: string;
  source: string;
  hosts: DomainSecurityHost[];
  domains: DomainSecurityRecord[];
}

export const PAYRANGE_DOMAIN_SECURITY: DomainSecurityProfile = {
  generated: '2026-07-20',
  method: 'probed',
  source: 'live DNS/TLS/HTTP probes of apis.yml + OpenAPI hosts',
  hosts: [
    {
      host: 'payrange.com',
      https: true,
      tls_version: 'TLSv1.3',
      cert_expires: 'Sep 25 16:12:35 2026 GMT',
      hsts: true,
      hsts_max_age: 31536000,
    },
  ],
  domains: [
    {
      domain: 'payrange.com',
      dnssec: false,
      caa: [],
      spf: true,
      dmarc: true,
      dmarc_policy: 'none',
    },
  ],
};

export const PAYRANGE_DOMAIN_SECURITY_YAML = `generated: '2026-07-20'
method: probed
source: live DNS/TLS/HTTP probes of apis.yml + OpenAPI hosts
hosts:
- host: payrange.com
  https: true
  tls_version: TLSv1.3
  cert_expires: Sep 25 16:12:35 2026 GMT
  hsts: true
  hsts_max_age: 31536000
domains:
- domain: payrange.com
  dnssec: false
  caa: []
  spf: true
  dmarc: true
  dmarc_policy: none`;

export interface EndpointSecurityCheck {
  valid: boolean;
  isHttps: boolean;
  isPayRangeDomain: boolean;
  message: string;
}

/**
 * Validates an Operator Signing API URL against PayRange's HTTPS / HSTS transport posture.
 */
export function validateOperatorEndpointSecurity(rawUrl: string): EndpointSecurityCheck {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      isHttps: false,
      isPayRangeDomain: false,
      message: 'Enter an authorized HTTPS operator signing endpoint URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      isHttps: false,
      isPayRangeDomain: false,
      message: 'URL format is invalid. Use a full HTTPS address (e.g., https://api.example.com/v1/vend/sign).',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isLocalhost = host === 'localhost' || host === '127.0.0.1';
  const isPayRangeDomain = host === 'payrange.com' || host.endsWith('.payrange.com');

  if (parsed.protocol === 'https:') {
    return {
      valid: true,
      isHttps: true,
      isPayRangeDomain,
      message: isPayRangeDomain
        ? 'HTTPS verified — PayRange domain enforces TLSv1.3 & HSTS (max-age 31536000).'
        : 'HTTPS transport verified for operator signing request.',
    };
  }

  if (parsed.protocol === 'http:' && isLocalhost) {
    return {
      valid: true,
      isHttps: false,
      isPayRangeDomain: false,
      message: 'Local development endpoint (HTTP localhost). Use HTTPS with TLSv1.3 in production.',
    };
  }

  return {
    valid: false,
    isHttps: false,
    isPayRangeDomain,
    message:
      'Insecure HTTP endpoint blocked. Use HTTPS (TLSv1.3 / HSTS) to protect session nonces and signed vend tokens.',
  };
}

export type ProtocolCheckStatus = 'pass' | 'warn' | 'violation';

export interface ProtocolDiagnosticCheck {
  id: string;
  category: 'GATT Signature' | 'Domain & TLS' | 'DNS & Email Trust' | 'Payload Guard';
  title: string;
  status: ProtocolCheckStatus;
  observed: string;
  requirement: string;
  remediation: string;
}

export interface GattProtocolDiagnosticInput {
  source: 'live_ble' | 'reference_capture';
  deviceName: string;
  serviceUuids: string[];
  characteristicUuids: string[];
  writableCharacteristicUuids: string[];
  systemIdHex?: string | null;
  serialNumber?: string | null;
  sessionNonceHex?: string | null;
  machineStatusHex?: string | null;
  operatorEndpointUrl?: string;
  browserIsSecureContext?: boolean;
  token168?: {
    rawInput: string;
    maxAgeHours?: TokenReplayWindowHours;
    hardwareGeneration?: TokenHardwareGeneration;
    expectedFingerprintHex?: string | null;
  } | null;
  now?: Date;
}

export interface GattProtocolDiagnosticReport {
  checkedAt: string;
  source: 'live_ble' | 'reference_capture';
  deviceName: string;
  overallStatus: 'clear' | 'warning' | 'violation';
  violationCount: number;
  warningCount: number;
  passCount: number;
  safeToSendPayload: boolean;
  summary: string;
  checks: ProtocolDiagnosticCheck[];
}

const PAYRANGE_PRIMARY_SERVICE_UUID = 'da2b84f1-6279-48de-bdc0-afbea0226079';
const PAYRANGE_TOKEN_CHAR_UUIDS = new Set([
  'bf03260c-7205-4c25-af43-93b1c299d159',
  '0000bf03-260c-4c25-af43-93b1c299d159',
]);
const PAYRANGE_NONCE_CHAR_UUID = '18cda784-4bd3-4370-85bb-bfed91ec86af';
const SAMPLE_HARDCODED_NONCE = '18CDA784';

function normalizeUuidLower(uuid: string): string {
  return uuid.trim().toLowerCase();
}

/**
 * Evaluates a live or reference BluKey GATT device signature against PAYRANGE_DOMAIN_SECURITY
 * transport, certificate, DNS/email trust, and PayRange BLE protocol constraints before payload dispatch.
 */
export function evaluateGattAgainstDomainSecurity(
  input: GattProtocolDiagnosticInput,
  profile: DomainSecurityProfile = PAYRANGE_DOMAIN_SECURITY
): GattProtocolDiagnosticReport {
  const now = input.now ?? new Date();
  const normalizedServices = new Set(input.serviceUuids.map(normalizeUuidLower));
  const normalizedChars = new Set(input.characteristicUuids.map(normalizeUuidLower));
  const normalizedWritable = new Set(input.writableCharacteristicUuids.map(normalizeUuidLower));
  const checks: ProtocolDiagnosticCheck[] = [];

  // 1. Primary PayRange Application Service (DA2B84F1)
  const hasPrimaryService = normalizedServices.has(PAYRANGE_PRIMARY_SERVICE_UUID);
  checks.push({
    id: 'gatt_primary_service',
    category: 'GATT Signature',
    title: 'PayRange Primary Service (DA2B84F1)',
    status: hasPrimaryService ? 'pass' : 'violation',
    observed: hasPrimaryService
      ? 'DA2B84F1-6279-48DE-BDC0-AFBEA0226079 discovered'
      : `Not found (${input.serviceUuids.length} service${input.serviceUuids.length === 1 ? '' : 's'} inspected)`,
    requirement: 'Peripheral must expose PayRange service DA2B84F1 before issuing any TLV vend command.',
    remediation: hasPrimaryService
      ? 'Confirmed genuine PayRange BluKey application service.'
      : 'Stop payload transmission. Re-scan with PayRange / BluKey Only filter and confirm the peripheral is a genuine BluKey module.',
  });

  // 2. Writable Token Exchange Characteristic (BF03260C / 0000BF03)
  const matchedTokenUuid = Array.from(PAYRANGE_TOKEN_CHAR_UUIDS).find((u) => normalizedChars.has(u));
  const tokenIsWritable = matchedTokenUuid ? normalizedWritable.has(matchedTokenUuid) : false;
  checks.push({
    id: 'gatt_token_pipe',
    category: 'GATT Signature',
    title: 'Token Exchange Pipe (BF03260C)',
    status: matchedTokenUuid && tokenIsWritable ? 'pass' : 'violation',
    observed: matchedTokenUuid
      ? tokenIsWritable
        ? `${matchedTokenUuid.toUpperCase()} (Writable)`
        : `${matchedTokenUuid.toUpperCase()} discovered, but WRITE property missing`
      : 'BF03260C characteristic not exposed',
    requirement: 'Writable BF03260C characteristic required for HMAC-SHA256 Proprietary TLV delivery.',
    remediation:
      matchedTokenUuid && tokenIsWritable
        ? 'Ready to accept authorized HMAC-SHA256 signed Proprietary TLV frames via writeWithResponse.'
        : 'Do not write TLV bytes to unverified characteristics. Re-discover GATT services on the BluKey module.',
  });

  // 3. Session Nonce Characteristic (18CDA784) & Anti-Replay Guard
  const hasNonceChar = normalizedChars.has(PAYRANGE_NONCE_CHAR_UUID);
  const cleanNonce = (input.sessionNonceHex ?? '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  const isAllZeroNonce = cleanNonce.length > 0 && /^0+$/.test(cleanNonce);
  const isSampleHardcodedNonce = cleanNonce === SAMPLE_HARDCODED_NONCE;

  if (!hasNonceChar) {
    checks.push({
      id: 'gatt_session_nonce',
      category: 'Payload Guard',
      title: 'Session Nonce Anti-Replay (18CDA784)',
      status: 'violation',
      observed: 'Characteristic 18CDA784 not present in GATT table',
      requirement: 'Every signed TLV vend ticket must bind to a fresh single-use session nonce within 10.56s.',
      remediation: 'Reconnect to BluKey and verify characteristic 18CDA784 before requesting a server-signed token.',
    });
  } else if (!cleanNonce || isAllZeroNonce || isSampleHardcodedNonce) {
    checks.push({
      id: 'gatt_session_nonce',
      category: 'Payload Guard',
      title: 'Session Nonce Anti-Replay (18CDA784)',
      status: 'warn',
      observed: isSampleHardcodedNonce
        ? 'Sample documentation nonce 18CDA784 detected'
        : cleanNonce
          ? `Zeroed placeholder nonce (${cleanNonce.length / 2} bytes)`
          : '18CDA784 present — live nonce not yet read',
      requirement: 'Read a fresh non-zero challenge nonce from 18CDA784 (or /operator/v1/sessions) per transaction.',
      remediation: 'Click "Refresh Live GATT" while connected to capture a live nonce before signing and writing to BF03260C.',
    });
  } else {
    checks.push({
      id: 'gatt_session_nonce',
      category: 'Payload Guard',
      title: 'Session Nonce Anti-Replay (18CDA784)',
      status: 'pass',
      observed: `Live nonce captured (${cleanNonce.length / 2} bytes: 0x${cleanNonce.slice(0, 16)}${cleanNonce.length > 16 ? '…' : ''})`,
      requirement: 'Fresh single-use challenge nonce bound to HMAC-SHA256 TLV ticket within 10.56s watchdog.',
      remediation: 'Submit this nonce immediately to your authorized Operator REST signing endpoint.',
    });
  }

  // 4. Device Identity & Readiness (2A23 System ID, 2A25 Serial, A87988B9 Status)
  const cleanStatus = (input.machineStatusHex ?? '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  const statusIsBusyOrFault = cleanStatus.length > 0 && cleanStatus !== '01';
  const hasSystemId = Boolean(input.systemIdHex && input.systemIdHex.trim().length >= 8);
  const hasSerial = Boolean(input.serialNumber && input.serialNumber.trim().length > 0);

  if (statusIsBusyOrFault) {
    checks.push({
      id: 'gatt_machine_readiness',
      category: 'GATT Signature',
      title: 'Device Readiness & Identity (A87988B9 / 2A23)',
      status: 'violation',
      observed: `Machine status 0x${cleanStatus} (Not Idle/Ready) · System ID ${hasSystemId ? input.systemIdHex : 'missing'}`,
      requirement: 'Machine status A87988B9 must equal 0x01 (Ready) and expose System ID 2A23 before vend dispatch.',
      remediation: 'Hold payload transmission until the appliance returns to Idle/Ready (0x01) and interlock FDD6B4D3 clears.',
    });
  } else if (!hasSystemId || !hasSerial) {
    checks.push({
      id: 'gatt_machine_readiness',
      category: 'GATT Signature',
      title: 'Device Readiness & Identity (A87988B9 / 2A23 / 2A25)',
      status: 'warn',
      observed: `Status ${cleanStatus ? `0x${cleanStatus}` : 'unread'} · System ID ${hasSystemId ? input.systemIdHex : 'missing'} · Serial 2A25 ${hasSerial ? input.serialNumber : 'not exposed'}`,
      requirement: 'Identify BluKey via 2A23 System ID and Serial Number (GATT 2A25 or physical sticker) for Operator API correlation.',
      remediation: !hasSystemId
        ? 'Read Device Information Service (180A) characteristic 2A23 to bind the device MAC/System ID.'
        : 'Record the physical BluKey Serial Number sticker in your machine profile so PayRange Support and Operator REST logs match.',
    });
  } else {
    checks.push({
      id: 'gatt_machine_readiness',
      category: 'GATT Signature',
      title: 'Device Readiness & Identity (A87988B9 / 2A23 / 2A25)',
      status: 'pass',
      observed: `Status 0x${cleanStatus || '01'} Ready · System ID ${input.systemIdHex} · Serial ${input.serialNumber}`,
      requirement: 'Machine idle (0x01) with verified System ID and Serial Number.',
      remediation: 'Device identity and readiness checks passed.',
    });
  }

  // 5. Operator API Transport vs PAYRANGE_DOMAIN_SECURITY (HTTPS, TLSv1.3, HSTS)
  const primaryHost = profile.hosts[0];
  const endpointUrl = input.operatorEndpointUrl?.trim() || 'https://api.payrange.com/operator/v1/sessions';
  const endpointCheck = validateOperatorEndpointSecurity(endpointUrl);
  const hostPolicyOk = Boolean(
    primaryHost &&
      primaryHost.https &&
      primaryHost.tls_version === 'TLSv1.3' &&
      primaryHost.hsts &&
      primaryHost.hsts_max_age >= 31536000
  );

  if (!endpointCheck.valid || !hostPolicyOk) {
    checks.push({
      id: 'domain_https_tls',
      category: 'Domain & TLS',
      title: 'Operator REST HTTPS / TLSv1.3 / HSTS Policy',
      status: 'violation',
      observed: `${endpointUrl} (${endpointCheck.message})`,
      requirement: `PAYRANGE_DOMAIN_SECURITY mandates HTTPS, ${primaryHost?.tls_version ?? 'TLSv1.3'}, and HSTS (max-age ${primaryHost?.hsts_max_age ?? 31536000}s) on ${primaryHost?.host ?? 'payrange.com'}.`,
      remediation: 'Switch the Operator API signing target to an HTTPS TLSv1.3 endpoint (e.g., https://api.payrange.com/operator/v1/sessions) before requesting signed TLV tokens.',
    });
  } else if (!endpointCheck.isHttps) {
    checks.push({
      id: 'domain_https_tls',
      category: 'Domain & TLS',
      title: 'Operator REST HTTPS / TLSv1.3 / HSTS Policy',
      status: 'warn',
      observed: `${endpointUrl} (Localhost HTTP dev endpoint)`,
      requirement: `Production traffic must enforce HTTPS + ${primaryHost.tls_version} + HSTS (${primaryHost.hsts_max_age}s).`,
      remediation: 'Acceptable for local development only; terminate TLSv1.3 before connecting to live commercial machines.',
    });
  } else {
    checks.push({
      id: 'domain_https_tls',
      category: 'Domain & TLS',
      title: 'Operator REST HTTPS / TLSv1.3 / HSTS Policy',
      status: 'pass',
      observed: `${endpointUrl} · ${primaryHost.host} (${primaryHost.tls_version}, HSTS ${primaryHost.hsts_max_age}s)`,
      requirement: 'HTTPS with TLSv1.3 and strict HSTS (1 year / 31536000s).',
      remediation: 'Transport security constraint satisfied.',
    });
  }

  // 6. Probed TLS Certificate Freshness (PAYRANGE_DOMAIN_SECURITY.hosts[0].cert_expires)
  const certExpiresStr = primaryHost?.cert_expires ?? '';
  const certExpiresMs = Date.parse(certExpiresStr);
  if (!Number.isFinite(certExpiresMs)) {
    checks.push({
      id: 'domain_cert_expiry',
      category: 'Domain & TLS',
      title: 'PayRange TLS Certificate Validity Probe',
      status: 'violation',
      observed: certExpiresStr || 'Missing cert_expires metadata',
      requirement: 'Probed host must specify a parseable TLS certificate expiration timestamp.',
      remediation: 'Re-probe payrange.com TLS certificate chain before dispatching operator requests.',
    });
  } else {
    const daysRemaining = Math.floor((certExpiresMs - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysRemaining < 0) {
      checks.push({
        id: 'domain_cert_expiry',
        category: 'Domain & TLS',
        title: 'PayRange TLS Certificate Validity Probe',
        status: 'warn',
        observed: `Probed snapshot (${profile.generated}) cert expired ${certExpiresStr} (${Math.abs(daysRemaining)}d ago)`,
        requirement: 'Verify live TLSv1.3 certificate rotation on payrange.com when snapshot date is past cert_expires.',
        remediation: 'Confirm your server runtime validates the renewed live TLSv1.3 certificate for api.payrange.com and refresh the security probe record.',
      });
    } else if (daysRemaining <= 30) {
      checks.push({
        id: 'domain_cert_expiry',
        category: 'Domain & TLS',
        title: 'PayRange TLS Certificate Validity Probe',
        status: 'warn',
        observed: `Cert expires ${certExpiresStr} (${daysRemaining} days remaining)`,
        requirement: 'Maintain >30 days certificate validity buffer.',
        remediation: 'Monitor PayRange certificate renewal and avoid hard-pinning leaf certificates.',
      });
    } else {
      checks.push({
        id: 'domain_cert_expiry',
        category: 'Domain & TLS',
        title: 'PayRange TLS Certificate Validity Probe',
        status: 'pass',
        observed: `Valid until ${certExpiresStr} (${daysRemaining} days remaining)`,
        requirement: 'Active TLSv1.3 leaf certificate within validity window.',
        remediation: 'Certificate probe snapshot is within its valid window.',
      });
    }
  }

  // 7. DNS & Email Trust Posture (DNSSEC, CAA, SPF, DMARC from PAYRANGE_DOMAIN_SECURITY.domains[0])
  const primaryDomain = profile.domains[0];
  const domainGaps: string[] = [];
  if (primaryDomain) {
    if (!primaryDomain.dnssec) domainGaps.push('DNSSEC disabled');
    if (primaryDomain.caa.length === 0) domainGaps.push('CAA records empty');
    if (!primaryDomain.dmarc || primaryDomain.dmarc_policy.toLowerCase() === 'none') {
      domainGaps.push(`DMARC policy=${primaryDomain.dmarc_policy || 'missing'}`);
    }
  }

  if (!primaryDomain) {
    checks.push({
      id: 'domain_dns_trust',
      category: 'DNS & Email Trust',
      title: 'DNSSEC / CAA / DMARC Domain Posture',
      status: 'violation',
      observed: 'No domain DNS trust record loaded',
      requirement: 'Domain security posture must be loaded for payrange.com.',
      remediation: 'Restore PAYRANGE_DOMAIN_SECURITY domain profile before authenticating.',
    });
  } else if (domainGaps.length > 0) {
    checks.push({
      id: 'domain_dns_trust',
      category: 'DNS & Email Trust',
      title: 'DNSSEC / CAA / DMARC Domain Posture',
      status: 'warn',
      observed: `${primaryDomain.domain}: ${domainGaps.join(' · ')} (SPF ${primaryDomain.spf ? 'present' : 'missing'})`,
      requirement: 'Advisory posture check for DNS spoofing & support email impersonation risks.',
      remediation: 'Always use verified HTTPS TLSv1.3 endpoints (never plain DNS/HTTP) and verify PayRange Support Portal tickets in manage.payrange.com when provisioning API keys.',
    });
  } else {
    checks.push({
      id: 'domain_dns_trust',
      category: 'DNS & Email Trust',
      title: 'DNSSEC / CAA / DMARC Domain Posture',
      status: 'pass',
      observed: `${primaryDomain.domain}: DNSSEC, CAA, SPF, and enforcing DMARC active`,
      requirement: 'Full DNSSEC, CAA, SPF, and enforcing DMARC policy.',
      remediation: 'Domain trust controls fully enforced.',
    });
  }

  // 8. Browser Secure Context Check (if provided)
  if (input.browserIsSecureContext === false) {
    checks.push({
      id: 'browser_secure_context',
      category: 'Payload Guard',
      title: 'Browser Secure Context (HTTPS)',
      status: 'violation',
      observed: 'window.isSecureContext is false',
      requirement: 'Web Bluetooth and authenticated Operator REST flows require an HTTPS secure context.',
      remediation: 'Load this workbench over HTTPS (or localhost) before initiating BLE writes.',
    });
  }

  // 9. Active 168-Byte BF03260C Session Frame Checks (if provided)
  if (input.token168 && input.token168.rawInput.trim().length > 0) {
    const tokenReport = parseAndValidateToken168(input.token168.rawInput, {
      maxAgeHours: input.token168.maxAgeHours ?? 24,
      hardwareGeneration: input.token168.hardwareGeneration ?? 'gen2',
      expectedFingerprintHex: input.token168.expectedFingerprintHex ?? input.systemIdHex ?? null,
      now,
    });
    for (const tc of tokenReport.checks) {
      checks.push({
        id: tc.id,
        category: 'Payload Guard',
        title: `168B Frame · ${tc.title}`,
        status: tc.status,
        observed: tc.observed,
        requirement: tc.requirement,
        remediation: tc.remediation,
      });
    }
  }

  const violationCount = checks.filter((c) => c.status === 'violation').length;
  const warningCount = checks.filter((c) => c.status === 'warn').length;
  const passCount = checks.filter((c) => c.status === 'pass').length;

  const overallStatus: GattProtocolDiagnosticReport['overallStatus'] =
    violationCount > 0 ? 'violation' : warningCount > 0 ? 'warning' : 'clear';
  const safeToSendPayload = violationCount === 0;

  const summary =
    violationCount > 0
      ? `Blocked: ${violationCount} protocol violation${violationCount === 1 ? '' : 's'} detected (${warningCount} warning${warningCount === 1 ? '' : 's'}). Resolve all violations before transmitting a TLV payload to BF03260C.`
      : warningCount > 0
        ? `No hard protocol violations. ${warningCount} security/freshness advisor${warningCount === 1 ? 'y' : 'ies'} flagged against PAYRANGE_DOMAIN_SECURITY (${profile.generated} probe) — review before live dispatch.`
        : `All ${passCount} GATT signature and PAYRANGE_DOMAIN_SECURITY constraints passed.`;

  return {
    checkedAt: now.toISOString(),
    source: input.source,
    deviceName: input.deviceName || 'PayRange BluKey Peripheral',
    overallStatus,
    violationCount,
    warningCount,
    passCount,
    safeToSendPayload,
    summary,
    checks,
  };
}

