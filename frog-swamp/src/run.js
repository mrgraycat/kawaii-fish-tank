// What a fresh run is, as the Phaser registry holds it. A swamp restarted in
// place keeps the registry, and a life spent is kept in it on purpose, so a run
// that truly begins starts by clearing it here rather than in each caller.

// Three lives, the bullfrog back at level one, and nothing of the last run: its
// score, the gems it gathered, the tongue it bought and the lessons it had
// reached. A run's saved data — the best score, the records and the skins — is
// not the registry's, and is left alone.
export function resetRunRegistry(registry) {
  registry.set('lives', 3);
  registry.set('bossLevel', 1);
  registry.remove('score');
  registry.remove('gems');
  registry.remove('upgrades');
  registry.remove('lesson');
}
