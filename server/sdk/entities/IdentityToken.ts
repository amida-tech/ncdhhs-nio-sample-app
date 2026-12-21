
/**
 * Complex type holding identity token and related info,
 * such as issuer, subject, audience, expiration, issued at, updated at,
 * fhir user, user authorizations, given name, family name, and name.
 */
export type IdentityTokenData = {
  iss: string;
  sub: string;
  aud: string;
  exp: number;
  iat: number;
  updated_at: number;
  fhirUser: string;
  user_authorizations: string[];
  given_name: string;
  family_name: string;
  name: string;
};

export class IdentityToken {
  public iss: string;
  public sub: string;
  public aud: string;
  public exp: number;
  public iat: number;
  public updatedAt: number;
  public fhirUser: string;
  public userAuthorizations: string[];
  public givenName: string;
  public familyName: string;
  public name: string;

  constructor(identityTokenData: IdentityTokenData) {
    this.iss = identityTokenData.iss;
    this.sub = identityTokenData.sub;
    this.aud = identityTokenData.aud;
    this.exp = identityTokenData.exp;
    this.iat = identityTokenData.iat;
    this.updatedAt = identityTokenData.updated_at;
    this.fhirUser = identityTokenData.fhirUser;
    this.userAuthorizations = identityTokenData.user_authorizations;
    this.givenName = identityTokenData.given_name;
    this.familyName = identityTokenData.family_name;
    this.name = identityTokenData.name;
  }
}