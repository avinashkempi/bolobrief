/**
 * Static parser for common project manifests (no code execution).
 */
export async function analyzeManifests(reader, tree = []) {
  const manifestsFound = [];
  const dependencies = [];
  const runtimes = [];

  const targets = tree.filter((p) => {
    const base = p.split('/').pop().toLowerCase();
    return base === 'package.json' || base === 'requirements.txt' || base === 'dockerfile' || base === 'docker-compose.yml';
  }).slice(0, 6);

  for (const filePath of targets) {
    const slice = await reader.readFileSlice(filePath, 1, 120);
    if (!slice?.snippet) continue;
    manifestsFound.push(filePath);
    const base = filePath.split('/').pop().toLowerCase();

    if (base === 'package.json') {
      try {
        const pkg = JSON.parse(slice.snippet);
        if (pkg.engines?.node) runtimes.push(`Node.js ${pkg.engines.node}`);
        for (const dep of Object.keys(pkg.dependencies || {})) {
          dependencies.push(`${dep} (${pkg.dependencies[dep]})`);
        }
      } catch {
        // Partial JSON slice
      }
    } else if (base === 'requirements.txt') {
      for (const line of slice.snippet.split('\n')) {
        const clean = line.trim();
        if (clean && !clean.startsWith('#')) dependencies.push(clean);
      }
    } else if (base === 'dockerfile') {
      const fromLine = slice.snippet.split('\n').find((l) => l.trim().toUpperCase().startsWith('FROM '));
      if (fromLine) runtimes.push(fromLine.trim());
    }
  }

  return {
    manifests_found: manifestsFound,
    dependencies: dependencies.slice(0, 30),
    runtimes: Array.from(new Set(runtimes)),
  };
}
