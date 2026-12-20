export const RUNTIME_PACKAGES: readonly string[];

export interface PackageNoticeMeta {
  name: string;
  version: string;
  license: string;
}

/** Where the games of the build come from. Left out, the games are the repository's virtual fixtures. */
export interface GridDataSource {
  kind: "grid";
  /** What the games cover, as one English phrase (see en.footer.coverage); may be empty. */
  coverage?: string;
}

export interface LoadNoticesOptions {
  includeVitePreload?: boolean;
  dataSource?: GridDataSource;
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
