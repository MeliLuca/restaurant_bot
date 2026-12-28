import type { TranslationKey } from "@/lib/i18n/dictionaries";

/**
 * A refused read or write, with the database's own code kept: the message alone
 * ("duplicate key value violates…") means nothing to who runs the restaurant.
 * Screens turn it into words with `errorText`.
 */
export class DbError extends Error {
  /** Postgres SQLSTATE or PostgREST code; "" when the server was not reached */
  readonly code: string | undefined;

  constructor(
    error: { code?: string; message: string },
    /** What a code means here, when the caller knows better than the default */
    readonly known: Record<string, TranslationKey> = {},
  ) {
    super(error.message);
    this.name = "DbError";
    this.code = error.code;
  }
}
