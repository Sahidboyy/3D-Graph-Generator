import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../data/presets';
import { createBlankProject, createInitialProjects } from './projects';
import {
  applyStudioDefaultToProject,
  clearStudioDefaultProfile,
  doesProjectMatchDefaultProfile,
  extractStudioDefaultProfile,
  loadStudioDefaultProfile,
  saveStudioDefaultProfile,
} from './projectDefaults';

test('extractStudioDefaultProfile captures general settings without dataset-specific content and round-trips via storage', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
  };

  const projects = createInitialProjects(1000);
  const tech = {
    ...projects.find((p) => p.id === 'preset-techGiants2026')!,
    aspectMode: '9:16' as const,
    musicVolume: 72,
    config: {
      ...PRESETS.techGiants2026,
      floorStyle: 'darkMirror' as const,
      pillarStyle: 'brushedSteel' as const,
      skyMode: 'goldenHour' as const,
      cameraLayout: 'twoRows' as const,
      scaleCurve: 'realDataLook' as const,
      heightMultiplier: 2.5,
      cameraStyle: 'orbitFinale' as const,
      secondsPerItem: 3.4,
      watermark: 'MyChannel',
    },
  };

  const profile = extractStudioDefaultProfile(tech, 5000);
  assert.equal(profile.aspectMode, '9:16');
  assert.equal(profile.musicVolume, 72);
  assert.equal(profile.configDefaults.floorStyle, 'darkMirror');
  assert.equal(profile.configDefaults.cameraLayout, 'twoRows');
  assert.equal(profile.configDefaults.heightMultiplier, 2.5);
  assert.equal(profile.configDefaults.watermark, 'MyChannel');
  assert.equal((profile.configDefaults as Record<string, unknown>).items, undefined);
  assert.equal((profile.configDefaults as Record<string, unknown>).title, undefined);
  assert.equal((profile.configDefaults as Record<string, unknown>).unitPrefix, undefined);

  assert.equal(saveStudioDefaultProfile(profile, mockStorage), true);
  const loaded = loadStudioDefaultProfile(mockStorage);
  assert.ok(loaded);
  assert.equal(loaded.aspectMode, '9:16');
  assert.equal(loaded.configDefaults.pillarStyle, 'brushedSteel');
  assert.equal(doesProjectMatchDefaultProfile(tech, loaded), true);

  assert.equal(clearStudioDefaultProfile(mockStorage), true);
  assert.equal(loadStudioDefaultProfile(mockStorage), null);
});

test('applyStudioDefaultToProject and createBlankProject apply general settings while preserving dataset items, titles, and units', () => {
  const projects = createInitialProjects(1000);
  const source = {
    ...projects[0],
    aspectMode: '9:16' as const,
    musicVolume: 55,
    config: {
      ...projects[0].config,
      floorStyle: 'wetConcrete' as const,
      cameraLayout: 'arc' as const,
      scaleCurve: 'realDataLook' as const,
      heightMultiplier: 3.0,
      flagSizeScale: 1.8,
      secondsPerItem: 2.8,
      watermark: 'Custom Studio',
    },
  };

  const profile = extractStudioDefaultProfile(source, 9000);

  const blank = createBlankProject(projects, 9500, profile);
  assert.equal(blank.name, 'Untitled Project');
  assert.equal(blank.config.title, 'UNTITLED PROJECT');
  assert.equal(blank.config.items.length, 5);
  assert.equal(blank.aspectMode, '9:16');
  assert.equal(blank.musicVolume, 55);
  assert.equal(blank.config.floorStyle, 'wetConcrete');
  assert.equal(blank.config.cameraLayout, 'arc');
  assert.equal(blank.config.scaleCurve, 'realDataLook');
  assert.equal(blank.config.heightMultiplier, 3.0);
  assert.equal(blank.config.watermark, 'Custom Studio');
  assert.equal(doesProjectMatchDefaultProfile(blank, profile), true);

  const tech = projects.find((p) => p.id === 'preset-techGiants2026')!;
  const updatedTech = applyStudioDefaultToProject(tech, profile, 9800);
  assert.equal(updatedTech.config.title, tech.config.title);
  assert.equal(updatedTech.config.unitPrefix, '$');
  assert.equal(updatedTech.config.unitSuffix, 'BILLION');
  assert.equal(updatedTech.config.items.length, tech.config.items.length);
  assert.equal(updatedTech.config.floorStyle, 'wetConcrete');
  assert.equal(updatedTech.config.cameraLayout, 'arc');
  assert.equal(doesProjectMatchDefaultProfile(updatedTech, profile), true);
});
