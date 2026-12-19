export const RUNTIME_PACKAGES: readonly string[];

export interface PackageNoticeMeta {
  name: string;
  version: string;
  license: string;
}

export interface ShippedNotices {
  projectLicense: string;
  thirdPartyNotices: string;
  riotNotice: string;
  riotDisclaimer: string;
  ddragonVersion: string;
  packages: PackageNoticeMeta[];
}

export function loadNotices(repoDir: string): ShippedNotices;
export function standaloneHtmlNoticeComments(repoDir: string): string;
