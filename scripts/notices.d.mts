export const RUNTIME_PACKAGES: readonly string[];

export interface PackageNoticeMeta {
  name: string;
  version: string;
  license: string;
}

export interface LoadNoticesOptions {
  includeVitePreload?: boolean;
}

export interface ShippedNotices {
  projectLicense: string;
  thirdPartyNotices: string;
  riotNotice: string;
  riotDisclaimer: string;
  riotLegalJibberJabber: string;
  ddragonVersion: string;
  packages: PackageNoticeMeta[];
}

export function loadNotices(repoDir: string, options?: LoadNoticesOptions): ShippedNotices;
export function standaloneHtmlNoticeComments(repoDir: string): string;
