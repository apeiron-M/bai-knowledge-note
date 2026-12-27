import type { PGlite } from "@electric-sql/pglite";

/** The same database, with every statement it is asked noted down. */
export function spyStatements(pglite: PGlite, statements: string[]): PGlite {
  const query: PGlite["query"] = (sql, ...rest) => {
    statements.push(sql);
    return pglite.query(sql, ...rest);
  };
  return new Proxy(pglite, {
    get(target, key) {
      if (key === "query") return query;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === "function"
        ? (value.bind(target) as unknown)
        : value;
    },
  });
}
