interface RequireContext {
  keys(): string[];
  <T>(id: string): T;
}

declare namespace NodeJS {
  interface Require {
    context(
      directory: string,
      useSubdirectories?: boolean,
      regExp?: RegExp
    ): RequireContext;
  }
}
