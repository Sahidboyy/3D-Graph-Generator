import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PRESETS } from '../data/presets';
import { getLogoCardAspectRatio, isLogoImageUrl } from '../engine/flagUtils';
import { getFlagAssetUrl } from '../engine/textures';
import type { RankingItem } from '../types/template';
import {
  buildProjectThumbnailSvgDataUrl,
  createBlankProject,
  createInitialProjects,
  deleteProject,
  duplicateProject,
  formatTimeRemaining,
  getOrderedFilteredProjects,
  INITIAL_PROJECT_PRESETS,
  loadProjectsState,
  PROJECTS_STORAGE_KEY,
  renameProject,
  reorderProjects,
  saveProjectsState,
  togglePinProject,
} from './projects';

test('createInitialProjects preserves all preset projects including Most Spoken Languages, Top 50 PC Games, and Top 50 Mobile Games', () => {
  const list = createInitialProjects(1_700_000_000_000);
  assert.equal(list.length, 19);
  assert.equal(list[0].name, '20 Countries');
  assert.deepEqual(list[0].config, PRESETS.populousCountries);

  const langs = list.find((p) => p.id === 'preset-mostSpokenLanguages');
  assert.ok(langs);
  assert.equal(langs.name, 'Most Spoken Languages');
  assert.equal(langs.config.title, 'MOST SPOKEN LANGUAGES IN THE WORLD');
  assert.equal(langs.config.items.length, 30);
  assert.equal(langs.config.secondsPerItem, 2);
  assert.equal(langs.config.theme, 'boldTiles');
  for (let i = 1; i < langs.config.items.length; i++) {
    assert.ok(
      langs.config.items[i].value > langs.config.items[i - 1].value,
      `Expected ascending speaker values at index ${i}`
    );
  }

  const pcGames = list.find((p) => p.id === 'preset-topPcGames2026');
  assert.ok(pcGames);
  assert.equal(pcGames.name, 'Top 50 PC Games');
  assert.equal(pcGames.config.title, 'TOP 50 MOST POPULAR PC GAMES IN 2026');
  assert.equal(pcGames.config.items.length, 50);
  assert.equal(pcGames.config.secondsPerItem, 2);
  assert.equal(pcGames.config.theme, 'boldTiles');
  for (let i = 0; i < pcGames.config.items.length; i++) {
    const it = pcGames.config.items[i];
    if (i > 0) {
      assert.ok(
        it.value > pcGames.config.items[i - 1].value,
        `Expected ascending PC player values at index ${i} (${it.name})`
      );
    }
    const imgUrl = it.imageUrl ?? '';
    assert.ok(imgUrl.startsWith('/assets/games/'), `Expected /assets/games/ URL for ${it.name}`);
    const diskPath = path.join(process.cwd(), 'public', imgUrl);
    assert.ok(fs.existsSync(diskPath), `Missing game logo on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 500, `Game logo too small: ${diskPath}`);
    const flagUrl = getFlagAssetUrl(it.country);
    assert.ok(flagUrl, `Missing flag mapping for country: ${it.country}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', flagUrl)),
      `Missing flag file on disk for ${it.country}: ${flagUrl}`
    );
  }

  const mobileGames = list.find((p) => p.id === 'preset-topMobileGames2026');
  assert.ok(mobileGames);
  assert.equal(mobileGames.name, 'Top 50 Mobile Games');
  assert.equal(mobileGames.config.title, 'TOP 50 MOBILE GAMES OF 2026');
  assert.equal(mobileGames.config.items.length, 50);
  assert.equal(mobileGames.config.secondsPerItem, 2);
  assert.equal(mobileGames.config.theme, 'boldTiles');
  assert.equal(mobileGames.config.unitSuffix, 'M PLAYERS');
  for (let i = 0; i < mobileGames.config.items.length; i++) {
    const it = mobileGames.config.items[i];
    if (i > 0) {
      assert.ok(
        it.value > mobileGames.config.items[i - 1].value,
        `Expected ascending mobile player values at index ${i} (${it.name})`
      );
    }
    const imgUrl = it.imageUrl ?? '';
    assert.ok(imgUrl.startsWith('/assets/games/'), `Expected /assets/games/ URL for ${it.name}`);
    const diskPath = path.join(process.cwd(), 'public', imgUrl);
    assert.ok(fs.existsSync(diskPath), `Missing mobile game logo on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 500, `Mobile game logo too small: ${diskPath}`);
    const flagUrl = getFlagAssetUrl(it.country);
    assert.ok(flagUrl, `Missing flag mapping for country: ${it.country}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', flagUrl)),
      `Missing flag file on disk for ${it.country}: ${flagUrl}`
    );
  }

  assert.equal(list[4].name, 'Footballers');
  assert.deepEqual(list[4].config, PRESETS.richestFootballers);
  assert.equal(list[10].name, 'Skyscrapers');
  assert.deepEqual(list[10].config, PRESETS.skyscrapers);

  const usStates = list.find((p) => p.id === 'preset-usStatesGdp2025');
  if (!usStates) throw new Error('Missing preset-usStatesGdp2025');
  assert.equal(usStates.name, 'US States by GDP (2025)');
  assert.equal(usStates.config.theme, 'boldTiles');
  assert.equal(usStates.config.scaleCurve, 'linear');
  assert.equal(usStates.config.cameraLayout, 'singleRow');
  assert.equal(usStates.config.panDirection, 'leftToRight');
  const usStatesItems: RankingItem[] = usStates.config.items;
  assert.equal(usStatesItems.length, 11);
  for (let i = 0; i < usStatesItems.length; i++) {
    const stateItem: RankingItem = usStatesItems[i];
    if (i > 0) {
      assert.ok(stateItem.value > usStatesItems[i - 1].value);
    }
    const flagUrl = getFlagAssetUrl(stateItem.country);
    if (!flagUrl) throw new Error(`Missing state flag mapping for ${stateItem.country}`);
    assert.equal(stateItem.imageUrl, flagUrl);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', flagUrl)),
      `Missing state SVG flag on disk: ${flagUrl}`
    );
  }

  const clubs = list.find((p) => p.id === 'preset-topFootballClubs2026');
  if (!clubs) throw new Error('Missing preset-topFootballClubs2026');
  assert.equal(clubs.name, 'Top 30 Football Clubs (2026)');
  assert.equal(clubs.config.theme, 'boldTiles');
  assert.equal(clubs.config.unitPrefix, '$');
  assert.equal(clubs.config.unitSuffix, 'BILLION');
  assert.equal(clubs.config.items.length, 30);
  assert.equal(clubs.config.items[0].name, 'Austin FC');
  assert.equal(clubs.config.items[29].name, 'Real Madrid');
  assert.equal(clubs.config.items[29].value, 9.5);
  for (let i = 0; i < clubs.config.items.length; i++) {
    const club = clubs.config.items[i];
    if (i > 0) {
      assert.ok(
        club.value > clubs.config.items[i - 1].value,
        `Expected strictly ascending club worth at index ${i} (${club.name})`
      );
    }
    const imgUrl = club.imageUrl ?? '';
    assert.ok(
      imgUrl.startsWith('/assets/clubs/') && imgUrl.endsWith('.png'),
      `Expected /assets/clubs/*.png URL for ${club.name}`
    );
    const diskPath = path.join(process.cwd(), 'public', imgUrl);
    assert.ok(fs.existsSync(diskPath), `Missing club crest on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 5000, `Real club PNG logo too small: ${diskPath}`);
    const flagUrl = getFlagAssetUrl(club.country);
    if (!flagUrl) throw new Error(`Missing flag mapping for ${club.country}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', flagUrl)),
      `Missing club nation flag SVG on disk: ${flagUrl}`
    );
  }

  const countries = list.find((p) => p.id === 'preset-richestCountries2026');
  if (!countries) throw new Error('Missing preset-richestCountries2026');
  assert.equal(countries.name, 'Top 50 Richest Countries');
  assert.equal(countries.config.theme, 'boldTiles');
  assert.equal(countries.config.dynamicMoneyScaleUnits, true);
  assert.equal(countries.config.unitPrefix, '$');
  assert.equal(countries.config.unitSuffix, 'BILLION');
  const countryItems: RankingItem[] = countries.config.items;
  assert.equal(countryItems.length, 50);
  assert.equal(countryItems[0].name, 'Finland');
  assert.equal(countryItems[49].name, 'United States');
  assert.equal(countryItems[49].value, 32642.4);
  for (let i = 0; i < countryItems.length; i++) {
    const item: RankingItem = countryItems[i];
    if (i > 0) {
      assert.ok(
        item.value > countryItems[i - 1].value,
        `Expected strictly ascending GDP at index ${i} (${item.name})`
      );
      assert.notEqual(
        item.accentColor,
        countryItems[i - 1].accentColor,
        `Expected distinct adjacent tile colors at index ${i} (${item.name})`
      );
    }
    const flagUrl = getFlagAssetUrl(item.country);
    if (!flagUrl) throw new Error(`Missing flag mapping for ${item.country}`);
    assert.equal(item.imageUrl, flagUrl, `Expected matching flag URL for ${item.name}`);
    const diskPath = path.join(process.cwd(), 'public', flagUrl);
    assert.ok(fs.existsSync(diskPath), `Missing country flag SVG on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 150, `Country flag SVG too small: ${diskPath}`);
    assert.notEqual(item.country.toLowerCase(), 'israel');
    assert.notEqual(item.name.toLowerCase(), 'israel');
  }
  assert.equal(getFlagAssetUrl('Israel'), '/assets/flags/ps.svg');
  assert.equal(getFlagAssetUrl('Palestine'), '/assets/flags/ps.svg');
  assert.equal(getFlagAssetUrl('Georgia (Country)'), '/assets/flags/ge.svg');
  assert.equal(getFlagAssetUrl('Georgia'), '/assets/flags/us-ga.svg');
  assert.equal(getFlagAssetUrl('England'), '/assets/flags/gb-eng.svg');
  assert.equal(getFlagAssetUrl('Cameroon'), '/assets/flags/cm.svg');

  for (const proj of list) {
    for (const it of proj.config.items) {
      assert.notEqual(it.country.trim().toLowerCase(), 'israel', `Found Israel country in ${proj.id}`);
      assert.notEqual(it.name.trim().toLowerCase(), 'israel', `Found Israel name in ${proj.id}`);
      assert.notEqual(it.imageUrl, '/assets/flags/il.svg', `Found il.svg in ${proj.id}`);
    }
  }

  const mvPlayers = list.find((p) => p.id === 'preset-mostValuableFootballers2026');
  if (!mvPlayers) throw new Error('Missing preset-mostValuableFootballers2026');
  assert.equal(mvPlayers.name, 'Most Valuable Footballers (2026)');
  assert.equal(mvPlayers.config.theme, 'boldTiles');
  assert.equal(mvPlayers.config.unitPrefix, '€');
  assert.equal(mvPlayers.config.unitSuffix, 'MILLION');
  const mvItems: RankingItem[] = mvPlayers.config.items;
  assert.equal(mvItems.length, 30);
  assert.equal(mvItems[0].name, 'Alexander Isak');
  assert.equal(mvItems[0].value, 100);
  assert.equal(mvItems[29].name, 'Lamine Yamal');
  assert.equal(mvItems[29].value, 250);
  for (let i = 0; i < mvItems.length; i++) {
    const it: RankingItem = mvItems[i];
    if (i > 0) {
      assert.ok(
        it.value >= mvItems[i - 1].value,
        `Expected non-decreasing market value at index ${i} (${it.name})`
      );
      assert.notEqual(
        it.accentColor,
        mvItems[i - 1].accentColor,
        `Expected distinct adjacent colors at index ${i} (${it.name})`
      );
    }
    const imgUrl = it.imageUrl ?? '';
    assert.ok(imgUrl.startsWith('/assets/footballers/'), `Expected footballer photo URL for ${it.name}`);
    const photoPath = path.join(process.cwd(), 'public', imgUrl);
    assert.ok(fs.existsSync(photoPath), `Missing footballer photo on disk: ${photoPath}`);
    assert.ok(fs.statSync(photoPath).size > 5000, `Footballer photo too small: ${photoPath}`);
    const flagUrl = getFlagAssetUrl(it.country);
    if (!flagUrl) throw new Error(`Missing flag mapping for ${it.country}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', flagUrl)),
      `Missing national flag SVG on disk for ${it.country}: ${flagUrl}`
    );
    assert.ok(!it.subBadge?.includes('▲'), `Unexpected ▲ in subBadge for ${it.name}`);
    assert.ok(!it.subBadge?.includes('▼'), `Unexpected ▼ in subBadge for ${it.name}`);
  }
  const upNames = mvItems.filter((it) => it.rankTrend === 'up').map((it) => it.name);
  const downNames = mvItems.filter((it) => it.rankTrend === 'down').map((it) => it.name);
  assert.equal(upNames.length, 8);
  assert.equal(downNames.length, 4);
  assert.deepEqual(upNames, [
    'Alexander Isak',
    'Florian Wirtz',
    'Aleksandar Pavlović',
    'Ayyoub Bouaddi',
    'Arda Güler',
    'Michael Olise',
    'Jude Bellingham',
    'Lamine Yamal',
  ]);
  assert.deepEqual(downNames, [
    'Bukayo Saka',
    'Cole Palmer',
    'Vinicius Junior',
    'Khvicha Kvaratskhelia',
  ]);
  for (const proj of list) {
    if (proj.id === 'preset-mostValuableFootballers2026') continue;
    for (const it of proj.config.items) {
      assert.equal(it.rankTrend, undefined, `Unexpected rankTrend in ${proj.id} (${it.name})`);
    }
  }

  const hpPlayers = list.find((p) => p.id === 'preset-highestPaidFootballers2026');
  if (!hpPlayers) throw new Error('Missing preset-highestPaidFootballers2026');
  assert.equal(hpPlayers.name, 'Top 30 Highest Paid Footballers');
  assert.equal(hpPlayers.config.theme, 'boldTiles');
  assert.equal(hpPlayers.config.unitPrefix, '$');
  assert.equal(hpPlayers.config.unitSuffix, 'MILLION');
  const hpItems: RankingItem[] = hpPlayers.config.items;
  assert.equal(hpItems.length, 30);
  assert.equal(hpItems[0].name, 'Bukayo Saka');
  assert.equal(hpItems[0].value, 20);
  assert.equal(hpItems[0].subBadge, '$384,750 / WEEK');
  assert.equal(hpItems[29].name, 'Cristiano Ronaldo');
  assert.equal(hpItems[29].value, 214.6);
  assert.equal(hpItems[29].subBadge, '$4M / WEEK');
  assert.equal(hpItems[28].name, 'Karim Benzema');
  assert.equal(hpItems[28].value, 107.3);
  for (let i = 0; i < hpItems.length; i++) {
    const it: RankingItem = hpItems[i];
    if (i > 0) {
      assert.ok(
        it.value >= hpItems[i - 1].value,
        `Expected non-decreasing salary at index ${i} (${it.name})`
      );
      assert.notEqual(
        it.accentColor,
        hpItems[i - 1].accentColor,
        `Expected distinct adjacent colors at index ${i} (${it.name})`
      );
    }
    const imgUrl = it.imageUrl ?? '';
    assert.ok(imgUrl.startsWith('/assets/footballers/'), `Expected footballer photo URL for ${it.name}`);
    const photoPath = path.join(process.cwd(), 'public', imgUrl);
    assert.ok(fs.existsSync(photoPath), `Missing footballer photo on disk: ${photoPath}`);
    assert.ok(fs.statSync(photoPath).size > 5000, `Footballer photo too small: ${photoPath}`);
    const flagUrl = getFlagAssetUrl(it.country);
    if (!flagUrl) throw new Error(`Missing flag mapping for ${it.country}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', flagUrl)),
      `Missing national flag SVG on disk for ${it.country}: ${flagUrl}`
    );
    assert.equal(it.rankTrend, undefined, `Unexpected rankTrend on highestPaidFootballers2026 (${it.name})`);
  }

  const tfPlayers = list.find((p) => p.id === 'preset-topFootballTransfers2026');
  if (!tfPlayers) throw new Error('Missing preset-topFootballTransfers2026');
  assert.equal(tfPlayers.name, 'Top 30 Football Transfers');
  assert.equal(tfPlayers.config.theme, 'boldTiles');
  assert.equal(tfPlayers.config.unitPrefix, '£');
  assert.equal(tfPlayers.config.unitSuffix, 'MILLION');
  const tfItems: RankingItem[] = tfPlayers.config.items;
  assert.equal(tfItems.length, 30);
  assert.equal(tfItems[0].name, 'Ibrahim Mbaye');
  assert.equal(tfItems[0].value, 47.1);
  assert.equal(tfItems[0].subBadge, 'PSG → ASTON VILLA');
  assert.equal(tfItems[29].name, 'Enzo Fernández');
  assert.equal(tfItems[29].value, 124.3);
  assert.equal(tfItems[29].subBadge, 'CHELSEA → MAN CITY');
  assert.equal(tfItems[28].name, 'Morgan Rogers');
  assert.equal(tfItems[28].value, 118.3);
  for (let i = 0; i < tfItems.length; i++) {
    const it: RankingItem = tfItems[i];
    if (i > 0) {
      assert.ok(
        it.value >= tfItems[i - 1].value,
        `Expected non-decreasing transfer fee at index ${i} (${it.name})`
      );
      assert.notEqual(
        it.accentColor,
        tfItems[i - 1].accentColor,
        `Expected distinct adjacent colors at index ${i} (${it.name})`
      );
    }
    const imgUrl = it.imageUrl ?? '';
    assert.ok(imgUrl.startsWith('/assets/footballers/'), `Expected footballer photo URL for ${it.name}`);
    const photoPath = path.join(process.cwd(), 'public', imgUrl);
    assert.ok(fs.existsSync(photoPath), `Missing footballer photo on disk: ${photoPath}`);
    assert.ok(fs.statSync(photoPath).size > 5000, `Footballer photo too small: ${photoPath}`);
    const flagUrl = getFlagAssetUrl(it.country);
    if (!flagUrl) throw new Error(`Missing flag mapping for ${it.country}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', flagUrl)),
      `Missing national flag SVG on disk for ${it.country}: ${flagUrl}`
    );
    assert.equal(it.rankTrend, undefined, `Unexpected rankTrend on topFootballTransfers2026 (${it.name})`);
  }
});

test('project CRUD operations (create blank, duplicate, rename, delete, pin, reorder) preserve state cleanly', () => {
  let projects = createInitialProjects(1000);
  const blank = createBlankProject(projects, 2000);
  assert.equal(blank.name, 'Untitled Project');
  assert.equal(blank.config.items.length, 5);
  assert.equal(blank.config.secondsPerItem, 2);
  projects = [blank, ...projects];

  const dupRes = duplicateProject(projects, 'preset-worldCup', 3000);
  assert.ok(dupRes.duplicated);
  assert.equal(dupRes.duplicated.name, 'World Cup Copy');
  assert.deepEqual(dupRes.duplicated.config, PRESETS.worldCup);
  projects = dupRes.projects;

  projects = renameProject(projects, blank.id, 'My Custom Ranking', 4000);
  assert.equal(projects.find((p) => p.id === blank.id)?.name, 'My Custom Ranking');

  projects = togglePinProject(projects, 'preset-skyscrapers');
  const ordered = getOrderedFilteredProjects(projects, '');
  assert.equal(ordered[0].id, 'preset-skyscrapers');

  const searched = getOrderedFilteredProjects(projects, 'languages');
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, 'preset-mostSpokenLanguages');

  const reordered = reorderProjects(projects, 'preset-skyscrapers', blank.id);
  assert.equal(reordered[0].id, 'preset-skyscrapers');

  const delRes = deleteProject(projects, blank.id, blank.id);
  assert.equal(delRes.projects.some((p) => p.id === blank.id), false);
  assert.ok(delRes.activeProjectId !== blank.id);
});

test('localStorage saveProjectsState and loadProjectsState round-trip changes and seed new built-in projects once', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  // Legacy 8-project payload without seededPresetIds should receive Most Spoken Languages while preserving user edits
  const legacyProjects = createInitialProjects(5000)
    .filter((p) => p.id !== 'preset-mostSpokenLanguages')
    .map((p) =>
      p.id === 'preset-youtubers'
        ? {
            ...p,
            aspectMode: '9:16' as const,
            musicVolume: 65,
            config: { ...p.config, title: 'EDITED YOUTUBERS TITLE' },
          }
        : p
    );

  saveProjectsState(
    { projects: legacyProjects, activeProjectId: 'preset-youtubers' },
    mockStorage
  );

  const restored = loadProjectsState(mockStorage);
  assert.equal(restored.activeProjectId, 'preset-youtubers');
  assert.equal(restored.projects.length, 19);
  assert.ok(restored.projects.some((p) => p.id === 'preset-mostSpokenLanguages'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-topPcGames2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-topMobileGames2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-usStatesGdp2025'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-topFootballClubs2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-richestCountries2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-mostValuableFootballers2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-highestPaidFootballers2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-topFootballTransfers2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-techGiants2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-mostPlayedRobloxGames'));
  const yt = restored.projects.find((p) => p.id === 'preset-youtubers');
  assert.ok(yt);
  assert.equal(yt.aspectMode, '9:16');
  assert.equal(yt.musicVolume, 65);
  assert.equal(yt.config.title, 'EDITED YOUTUBERS TITLE');

  // If user subsequently deletes Most Spoken Languages, it stays deleted across reloads
  const afterDelete = deleteProject(
    restored.projects,
    'preset-mostSpokenLanguages',
    restored.activeProjectId
  );
  saveProjectsState({ ...afterDelete, seededPresetIds: restored.seededPresetIds }, mockStorage);
  const reloadedAfterDelete = loadProjectsState(mockStorage);
  assert.equal(
    reloadedAfterDelete.projects.some((p) => p.id === 'preset-mostSpokenLanguages'),
    false
  );
});

test('SVG thumbnails and ETA formatter return valid outputs', () => {
  const list = createInitialProjects(1000);
  const svgUrl = buildProjectThumbnailSvgDataUrl(list[0]);
  assert.ok(svgUrl.startsWith('data:image/svg+xml;utf8,'));
  assert.equal(formatTimeRemaining(0.2, 0), 'Calculating...');
  assert.equal(formatTimeRemaining(10, 50), '10s left');
  assert.equal(formatTimeRemaining(30, 25), '1m 30s left');
});

test('loadProjectsState migrates legacy ▲/▼ subBadge markers into rankTrend for mostValuableFootballers2026 only', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  const projects = createInitialProjects(1000).map((p) => {
    if (p.id !== 'preset-mostValuableFootballers2026') return p;
    return {
      ...p,
      config: {
        ...p.config,
        items: p.config.items.map((it) => {
          if (it.name === 'Lamine Yamal') {
            return { ...it, rankTrend: undefined, subBadge: 'AGE 19 · BARCELONA · ▲' };
          }
          if (it.name === 'Khvicha Kvaratskhelia') {
            return { ...it, rankTrend: undefined, subBadge: 'AGE 25 · PSG · ▼' };
          }
          return it;
        }),
      },
    };
  });
  saveProjectsState({ projects, activeProjectId: 'preset-mostValuableFootballers2026' }, mockStorage);
  const loaded = loadProjectsState(mockStorage);
  const mv = loaded.projects.find((p) => p.id === 'preset-mostValuableFootballers2026');
  assert.ok(mv);
  const yamal = mv.config.items.find((it) => it.name === 'Lamine Yamal');
  const kvara = mv.config.items.find((it) => it.name === 'Khvicha Kvaratskhelia');
  assert.equal(yamal?.rankTrend, 'up');
  assert.equal(yamal?.subBadge, 'AGE 19 · BARCELONA');
  assert.equal(kvara?.rankTrend, 'down');
  assert.equal(kvara?.subBadge, 'AGE 25 · PSG');
});

test('techGiants2026 includes 50 ascending companies with distinct adjacent colors, valid flags, and real logo PNGs on disk', () => {
  const list = createInitialProjects(1_700_000_000_000);
  const tech = list.find((p) => p.id === 'preset-techGiants2026');
  assert.ok(tech);
  assert.equal(tech.name, 'Top 50 Tech Giants (2026)');
  assert.equal(tech.config.items.length, 50);
  assert.equal(tech.config.items[0].name, 'Automatic Data Processing');
  assert.equal(tech.config.items[0].value, 125.37);
  assert.equal(tech.config.items[49].name, 'Apple');
  assert.equal(tech.config.items[49].value, 5023.0);
  assert.equal(tech.config.dynamicMoneyScaleUnits, true);
  assert.equal(tech.config.scaleCurve, 'realComparison');
  assert.equal(createBlankProject([]).config.scaleCurve, 'realComparison');
  assert.equal(tech.config.unitPrefix, '$');
  assert.equal(tech.config.unitSuffix, 'BILLION');

  for (let i = 0; i < tech.config.items.length; i++) {
    const item: RankingItem = tech.config.items[i];
    if (i > 0) {
      assert.ok(
        item.value > tech.config.items[i - 1].value,
        `Expected strictly ascending value at index ${i} (${item.name})`
      );
      assert.notEqual(
        item.accentColor,
        tech.config.items[i - 1].accentColor,
        `Expected distinct adjacent tile colors at index ${i} (${item.name})`
      );
    }
    assert.ok(item.imageUrl, `Missing logo imageUrl for ${item.name}`);
    assert.equal(item.imageUrl.endsWith('.png'), true, `Expected real PNG logo for ${item.name}`);
    assert.equal(isLogoImageUrl(item.imageUrl), true, `Expected logo classification for ${item.imageUrl}`);
    const logoDiskPath = path.join(process.cwd(), 'public', item.imageUrl);
    assert.ok(fs.existsSync(logoDiskPath), `Missing logo PNG on disk: ${logoDiskPath}`);
    const header = fs.readFileSync(logoDiskPath).subarray(0, 4).toString('hex');
    assert.equal(header, '89504e47', `Expected valid PNG header for ${logoDiskPath}`);
    assert.ok(fs.statSync(logoDiskPath).size > 500, `Logo PNG too small: ${logoDiskPath}`);

    const flagUrl = getFlagAssetUrl(item.country);
    assert.ok(flagUrl, `Missing flag mapping for ${item.country} (${item.name})`);
    const flagDiskPath = path.join(process.cwd(), 'public', flagUrl);
    assert.ok(fs.existsSync(flagDiskPath), `Missing flag SVG on disk: ${flagDiskPath}`);
  }

  // Saved projects with legacy /assets/tech/*-logo.svg migrate automatically to .png
  const legacyTech = structuredClone(tech);
  legacyTech.config.items[49].imageUrl = '/assets/tech/apple-logo.svg';
  legacyTech.config.spotlight.imageUrl = '/assets/tech/apple-logo.svg';
  const mem = new Map<string, string>([
    [
      PROJECTS_STORAGE_KEY,
      JSON.stringify({
        projects: [legacyTech],
        activeProjectId: legacyTech.id,
        seededPresetIds: INITIAL_PROJECT_PRESETS.map((p) => p.key),
      }),
    ],
  ]);
  const loaded = loadProjectsState({ getItem: (k) => mem.get(k) ?? null });
  const migratedTech = loaded.projects.find((p) => p.id === 'preset-techGiants2026');
  assert.equal(migratedTech?.config.items[49].imageUrl, '/assets/tech/apple-logo.png');
  assert.equal(migratedTech?.config.spotlight.imageUrl, '/assets/tech/apple-logo.png');
});

test('mostPlayedRobloxGames includes 30 ascending Roblox games with exact player counts, distinct adjacent colors, and real 512x512 logo PNGs on disk', () => {
  const list = createInitialProjects(1_700_000_000_000);
  const roblox = list.find((p) => p.id === 'preset-mostPlayedRobloxGames');
  assert.ok(roblox);
  assert.equal(roblox.name, 'Most Played Roblox Games');
  assert.equal(roblox.config.title, 'MOST PLAYED ROBLOX GAMES');
  assert.equal(roblox.config.items.length, 30);
  assert.equal(roblox.config.items[0].name, 'Forsaken');
  assert.equal(roblox.config.items[0].value, 79019);
  assert.equal(roblox.config.items[29].name, 'Steal An Egg');
  assert.equal(roblox.config.items[29].value, 1700015);
  assert.equal(roblox.config.scaleCurve, 'realComparison');
  assert.equal(roblox.config.unitSuffix, 'PLAYERS ONLINE');

  for (let i = 0; i < roblox.config.items.length; i++) {
    const item: RankingItem = roblox.config.items[i];
    if (i > 0) {
      assert.ok(
        item.value > roblox.config.items[i - 1].value,
        `Expected ascending player count at index ${i} (${item.name})`
      );
      assert.notEqual(
        item.accentColor,
        roblox.config.items[i - 1].accentColor,
        `Expected distinct adjacent colors at index ${i} (${item.name})`
      );
    }
    assert.ok(item.imageUrl, `Missing Roblox logo imageUrl for ${item.name}`);
    assert.ok(
      item.imageUrl.startsWith('/assets/games/roblox/') && item.imageUrl.endsWith('.png'),
      `Expected local Roblox PNG logo for ${item.name}`
    );
    assert.equal(isLogoImageUrl(item.imageUrl), true, `Expected logo classification for ${item.imageUrl}`);
    assert.equal(getLogoCardAspectRatio(item.imageUrl), 1.0, `Expected 1:1 square icon card aspect for ${item.imageUrl}`);
    const logoDiskPath = path.join(process.cwd(), 'public', item.imageUrl);
    assert.ok(fs.existsSync(logoDiskPath), `Missing Roblox PNG on disk: ${logoDiskPath}`);
    const buf = fs.readFileSync(logoDiskPath);
    assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `Invalid PNG header for ${logoDiskPath}`);
    assert.equal(buf.readUInt32BE(16), 512, `Expected 512px width for ${logoDiskPath}`);
    assert.equal(buf.readUInt32BE(20), 512, `Expected 512px height for ${logoDiskPath}`);

    const flagUrl = getFlagAssetUrl(item.country);
    assert.ok(flagUrl, `Missing flag mapping for ${item.country} (${item.name})`);
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', flagUrl)), `Missing flag SVG on disk: ${flagUrl}`);
  }
});
