const fs = require('fs');
const path = require('path');

/**
 * Seeds starter workspace guide files and a sample production skill ONLY on first boot
 * when the skills registry is empty and documents folder is empty.
 */
function seedInitialWorkspace(config, storage, skillsService) {
  const docsItems = fs.readdirSync(config.paths.documents).filter((f) => f !== '.gitkeep');
  if (docsItems.length === 0) {
    const welcomeGuide = [
      '# MotionFoundry Workspace Guide',
      '',
      'Welcome to **MotionFoundry** — your local creative production server, media asset manager, and AI skills workspace.',
      '',
      '## Storage Layout',
      '- `videos/uploads` — Raw camera footage, screen recordings, and imported clips',
      '- `videos/generated` — AI-generated video renders and motion passes',
      '- `audio` — Voiceovers, dialogue stems, sound design, and music cues',
      '- `images` — Style frames, storyboards, textures, and reference stills',
      '- `documents` — Scripts, shot lists, creative briefs, and prompt libraries',
      '- `assets/characters` — Character turnarounds, rigs, LoRA references, and consistency sheets',
      '- `assets/templates` — Motion graphics templates, LUTs, and reusable overlays',
      '- `projects` — Active scene timelines, compositions, and creative experiments',
      '- `skills` — Reusable AI agent skills, workflows, and inspected GitHub repositories',
      '- `downloads/tools` — External tools, archives, and utility packages',
      '',
      '## Safety & Recovery',
      '- Deleted files and folders are moved to the workspace **Trash** first so accidental deletions can be restored.',
      '- Imported skills and repositories are **passively inspected** — external scripts are never executed automatically.',
      '- Use **Snapshots & Recovery** in the top bar (or `npm run backup`) to create full `.tar.gz` workspace backups.',
      ''
    ].join('\n');

    fs.writeFileSync(path.join(config.paths.documents, 'Workspace-Guide.md'), welcomeGuide);
  }

  const skills = skillsService.listSkills();
  if (skills.length === 0) {
    skillsService.createManualSkill({
      name: 'Motion Graphics Shot Breakdown',
      category: 'video-workflow',
      description: 'Structured shot-list, camera motion, lighting, and timing specification template for AI-assisted video and motion production.',
      license: 'MIT',
      instructions: [
        '### Objective',
        'Convert a creative brief into frame-accurate shot specifications ready for motion graphics or AI video generation.',
        '',
        '### Workflow Steps',
        '1. **Scene Intent**: Define mood, aspect ratio (16:9 / 9:16 / 1:1), frame rate (24/30/60 fps), and duration.',
        '2. **Visual Continuity**: Link reference stills from `images/` and character sheets from `assets/characters/`.',
        '3. **Camera & Motion**: Specify focal length, camera movement (dolly, pan, locked-off), and easing curve.',
        '4. **Audio Sync**: Note beat markers or voiceover timestamps from `audio/`.',
        '5. **Render Output**: Store generated passes in `videos/generated/` with versioned filenames (`scene01_v01.mp4`).'
      ].join('\n')
    });
  }
}

module.exports = { seedInitialWorkspace };
