import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PRESETS } from '../data/presets';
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
  loadProjectsState,
  renameProject,
  reorderProjects,
  saveProjectsState,
  togglePinProject,
} from './projects';

test('createInitialProjects preserves all preset projects including Most Spoken Languages, Top 50 PC Games, and Top 50 Mobile Games', () => {
  const list = createInitialProjects(1_700_000_000_000);
  assert.equal(list.length, 13);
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
  assert.equal(restored.projects.length, 13);
  assert.ok(restored.projects.some((p) => p.id === 'preset-mostSpokenLanguages'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-topPcGames2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-topMobileGames2026'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-usStatesGdp2025'));
  assert.ok(restored.projects.some((p) => p.id === 'preset-topFootballClubs2026'));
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
