// Tests de la carte de navigation (core/nav-model.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ESPACES, situer, espaceParTouche, correspond } from '../core/nav-model.js';

test('Navigation · 5 espaces, 11 modules, chaque onglet dans un seul espace', () => {
  assert.deepEqual(ESPACES.map((e) => e.t), ['Aujourd’hui', 'Mes parties', 'S’entraîner', 'Répertoire', 'Jouer']);
  const tabs = ESPACES.flatMap((e) => e.subs.map((s) => s.tab));
  assert.equal(tabs.length, 11);
  assert.equal(new Set(tabs).size, tabs.length);
});

test('Navigation · situer un onglet dans son espace', () => {
  assert.equal(situer('strategy').espace.t, 'Mes parties');
  assert.equal(situer('strategy').sub.t, 'Erreurs');
  assert.equal(situer('free').espace.k, 'play');
  assert.equal(situer('settings').espace.k, 'settings');
  assert.equal(situer('inconnu'), null);
});

test('Navigation · G + lettre', () => {
  assert.equal(espaceParTouche('P').k, 'games');
  assert.equal(espaceParTouche('e').k, 'train');
  assert.equal(espaceParTouche(',').k, 'settings');
  assert.equal(espaceParTouche('z'), null);
});

test('Navigation · recherche sans accents ni casse, tous les mots', () => {
  assert.ok(correspond('S’entraîner › Révision', 'revision'));
  assert.ok(correspond('Sicilienne Najdorf · Défaite', 'najd defaite'));
  assert.ok(!correspond('Sicilienne Najdorf', 'najdorf dragon'));
  assert.ok(correspond('n’importe quoi', ''));
});
