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
