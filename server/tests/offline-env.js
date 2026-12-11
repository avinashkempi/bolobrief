// Keep regular tests deterministic when the developer has real credentials in .env.
// Individual test files set their own fake credentials before importing the app.
for (const provider of ['GROQ', 'GEMINI']) {
  for (const suffix of ['', '_1', '_2', '_3']) {
    process.env[`${provider}_API_KEY${suffix}`] = '';
  }
}
process.env.STT_PROVIDER = 'local';
process.env.STT_URL = 'http://127.0.0.1:59998';
process.env.TTS_URL = 'http://127.0.0.1:59997';
