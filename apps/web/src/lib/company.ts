/**
 * Who answers for Dolphin. The public pages show each line only once it is filled in, so nothing
 * invented is ever published. The privacy notice must name the owner and an address before
 * signing up restaurants.
 */
export interface CompanyContact {
  legalName: string | null;
  address: string | null;
  email: string | null;
  /** Ten digits, without spaces or country code. */
  whatsapp: string | null;
  supportHours: string | null;
}

export const COMPANY: CompanyContact = {
  legalName: null,
  address: null,
  email: null,
  whatsapp: null,
  supportHours: null,
};
