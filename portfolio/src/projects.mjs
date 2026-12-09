export const gameURL = process.env.GAME_URL || 'https://tikitakalol-live.omaralhassan90-d2a.workers.dev/';
export const github = 'https://github.com/omar2300';

// Each cover uses project media. The arcade photograph belongs to the home page.
export const projects = [
  {
    slug: 'scarab', title: 'Scarab', category: 'Games', format: 'Puzzle · Windows',
    color: '#ffc16e', cover: 'scarab-day.webp', alt: 'The warm paper-textured board from Scarab, with its original beetle artwork.', art: 'scarab',
    summary: 'A puzzle played between the worlds of the living and the dead.',
    role: 'Team project', tools: 'Unity', context: 'DM i spiludvikling · 2019',
    action: ['Download on itch.io','https://venelyx.itch.io/scarab'],
    intro: 'Scarab is the game my friends and I made for DM i spiludvikling in 2019. Moving between two realms is the idea at the heart of the puzzle.',
    sections: [
      ['One board, two worlds', 'The warm day board and the cooler night board give the two realms different identities. The game video shows how the board changes as you move between them.'],
      ['A weekend with the team', 'Scarab placed first in Judge’s Choice. The judges also ranked it first for Fun, Feel, and Use of Theme. The Windows build is still available on our team’s itch.io page.']
    ],
    module: 'realms', extra: ['Official jam results','https://itch.io/jam/dm-i-spiludvikling-2019/results']
  },
  {
    slug: 'tikitakalol', title: 'TikiTakaLoL', category: 'Games', format: 'Online multiplayer · Browser',
    color: '#87d5c6', cover: 'tikitakalol.jpg', alt: 'League of Legends artwork used in TikiTakaLoL.', art: 'tiki',
    summary: 'Claim the grid with your League of Legends champion knowledge.',
    role: 'Game development', tools: 'JavaScript', context: 'Browser game',
    action: ['Play TikiTakaLoL',gameURL],
    intro: 'Pick a square. Read its region and lane. Name a champion who fits both to claim it. Three in a row wins.',
    sections: [
      ['A board built from champion data', 'Rows are lanes and columns are regions. The game reads a champion dataset and checks the intersection for the square you choose. A missed answer passes the turn.'],
      ['A game to send to a friend', 'You can share the game’s own address, enter a private match code, or find a random opponent. The shared board and the rematch vote belong to the match server.']
    ],
    module: 'tiki', extra: ['Original project on GitHub',github+'/tikitakalol']
  },
  {
    slug: 'movement-shooter', title: 'Movement Shooter', category: 'Games', format: 'Action FPS · Unity',
    color: '#ffaa55', cover: 'movement-boss.webp', alt: 'The giant robot from the FPS boss scene, with dark armor, a cyan visor and red weak points.', art: 'movement',
    summary: 'A first-person playground for grinding, grappling, and keeping momentum.',
    role: 'Gameplay programming', tools: 'Unity / C#', context: 'Movement prototype',
    intro: 'This prototype started with a question about movement. How much can you do between leaving the ground and touching it again?',
    sections: [
      ['Two hooks, one launch', 'Each grapple has its own slot. Attaching both lines to static anchors lets the player build tension and slingshot out. Hooking an enemy creates a different opportunity for an aerial engagement.'],
      ['Building a course for the controller', 'The obstacle course gives jumping, wall-running, grinding and grappling their own geometry. Rotate the actual course layout to see how the anchors sit above the platforms. The project also has tutorial and boss scenes.']
    ],
    module: 'course'
  },
  {
    slug: 'feellab', title: 'FeelLab', category: 'Experiments', format: 'Driving physics · Unity',
    color: '#d3a7ff', cover: 'feellab-car.webp', alt: 'The red test vehicle built in the original FeelLab Unity scene.', art: 'feel',
    summary: 'A driving lab for measuring the difference a handling change makes.',
    role: 'Vehicle programming', tools: 'Unity / C#', context: 'Handling experiment',
    intro: 'FeelLab gives a steering adjustment a fair comparison. Two runs begin with the same driver inputs, so you can examine how the car responds.',
    sections: [
      ['Starting a drift the same way twice', 'The comparison feeds the car a timed sequence of steering, throttle and handbrake. Live input takes over after the flick, and the telemetry records what follows.'],
      ['The test vehicle', 'The simple body, wheel markers and contrasting cabin make the car’s orientation easy to read. The model here comes directly from the Unity scene.']
    ],
    module: 'car'
  },
  {
    slug: 'sonic-lost-runners', title: 'Sonic Lost Runners', category: 'Games', format: 'Endless runner · Browser',
    color: '#7fa9ff', cover: 'https://img.itch.zone/aW1nLzE3MDM0Nzg1LnBuZw==/315x250%23c/vlta%2Ff.png', alt: 'The official itch.io cover of Sonic Lost Runners, with Sonic running along a white track.', art: 'sonic',
    summary: 'A browser-playable fan prototype about speed and movement timing.',
    role: 'Game code', tools: 'Godot', context: 'Fan prototype',
    action: ['Play on itch.io','https://omar23000.itch.io/sonic-lost-runners'],
    intro: 'I built this infinite runner in Godot to explore the mechanics of Sonic Runners. The prototype runs directly in a browser.',
    sections: [
      ['A playable movement test', 'The itch.io build uses the arrow keys, Space and E. Open the game on a keyboard to try the timing for yourself.'],
      ['Credits', 'The programming is mine. The Sonic characters, models and assets used in this fan prototype are Sega’s.']
    ]
  },
  {
    slug: 'proxileague', title: 'ProxiLeague', category: 'Experiments', format: 'Computer vision · Python',
    color: '#73e6b2', cover: 'proxileague-detections.webp', alt: 'Four real validation frames with champion detections from the ProxiLeague minimap model.', art: 'proxi',
    summary: 'Reading champion positions from a League spectator minimap.',
    role: 'Systems programming', tools: 'Python / YOLO', context: 'Proximity chat experiment',
    intro: 'The minimap already contains the information a proximity chat system needs. The challenge is turning a tiny champion portrait into a reliable position.',
    sections: [
      ['From pixels to positions', 'The capture script crops the map, runs the detection model and normalizes its coordinates. It sends positions and confidence alongside champion state.'],
      ['Seeing the model’s output', 'The four images on this page are real validation frames. The boxes show which icons the model picked out in each minimap.']
    ],
    extra: ['Explore the source',github+'/prxoileague']
  },
  {
    slug: 'vampire-survive-together', title: 'Vampire Survive Together', category: 'Games', format: 'Co-op survival · Unity',
    color: '#f5a1aa', cover: 'coop.webp', alt: 'The Unity player prefab, with a white capsule, translucent cyan sword and reactive aim ring.', art: 'coop',
    summary: 'A co-op survival prototype with Steam lobbies and networked combat.',
    role: 'Gameplay and networking', tools: 'Unity / Netcode', context: 'Co-op prototype',
    intro: 'Bringing a second player into a survival game changes ordinary details, from who controls the camera to when a hit becomes visible.',
    sections: [
      ['Getting into the same session', 'The lobby manager handles Steam lobby creation, invites and joining. The player camera follows its owner while combat is resolved on the server.'],
      ['Making damage readable', 'The world-space UI Toolkit tally groups rapid hits, stays visible for a moment, then drops and fades.']
    ]
  },
  {
    slug: 'movement-simulation', title: 'Movement Simulation', category: 'Experiments', format: 'Simulation · Unity',
    color: '#85c5ff', cover: 'simulation.webp', alt: 'An overhead view of the test corridor and obstacles from the Unity simulation scene.', art: 'sim',
    summary: 'Generations of agents, recorded ghosts, and changes to movement abilities.',
    role: 'Simulation programming', tools: 'Unity / C#', context: 'Movement experiment',
    intro: 'This experiment records runs through a course, measures progress toward a goal and replays earlier attempts as ghosts.',
    sections: [
      ['What changes between runs', 'The simulation moves between running, replaying, resetting and choosing a mutation. Jump, dash, wall-run and lidar are among the available changes.'],
      ['Keeping a run to compare', 'Ghost recording and playback make a previous attempt visible. The fitness tracker and generation statistics keep the comparison grounded in the run data.']
    ]
  }
];
