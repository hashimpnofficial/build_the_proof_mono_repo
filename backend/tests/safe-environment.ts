// Runs before importing any application module. Never inherit a developer or
// hosted DATABASE_URL into tests. Integration fixtures explicitly replace this
// with the connection URL of a newly-created disposable container.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://blocked:blocked@127.0.0.1:1/tests_require_disposable_database';
