// Preload mock for server-only in unit test environment
try {
  const resolved = require.resolve("server-only");
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports: {},
  } as NodeModule;
} catch {
  // Ignore if not present
}

