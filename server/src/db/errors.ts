export class DatabaseError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export class MigrationError extends DatabaseError {
  constructor(
    public readonly version: number,
    public readonly migrationName: string,
    message: string,
    cause?: unknown
  ) {
    super(
      `Migration ${version} (${migrationName}) failed: ${message}`,
      cause
    );
    this.name = 'MigrationError';
  }
}

