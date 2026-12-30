// Every sentence of the page that does not come from a project card.

export const site = {
  url: 'https://wia.prashansa.com.np',
  title: 'Machine learning on a light table',
  description:
    'I’m Prashansa Tuladhar. I’ve laid out my machine learning projects like cels on a light table. See what each one does, then try the site or read the code.',
  name: 'Prashansa Tuladhar',
};

export const links = {
  portfolio: 'https://prashansa.com.np/',
  work: 'https://prashansa.com.np/#work',
  github: 'https://github.com/Prasha0x0',
  email: 'prashansatuladhar@gmail.com',
  wia: 'https://www.wianepal.org/',
  source: 'https://github.com/Prasha0x0/wia.prashansa.com.np',
};

export const start = {
  nav: 'Start',
  title: 'Machine learning on a light table',
  hello: 'Hi, I’m Prashansa Tuladhar. I build machine learning projects in Kathmandu.',
  // The words around the link to WIA Nepal.
  wiaBefore: 'In 2026 I participated in',
  wiaName: 'WIA Nepal',
  wiaAfter: ". It belongs to the world of animation, so I laid my projects out on an animator’s table.",
  how: 'I put one project on each cel. Lift a cel off the pegs to see what’s next.',
  first: 'Lift the first cel',
  // # is the number of projects.
  all: 'All # projects',
  sheet: 'Exposure sheet',
  personal: 'This is my own page. It’s not an official page for WIA Nepal.',
  alt: 'Animation paper on three pegs, with a pencil drawing of a ball bouncing three times before coming to rest.',
};

/** The slide where the visitor draws. */
export const draw = {
  nav: 'Your turn',
  title: 'I saved a cel for you',
  tagline: 'Start with a doodle. Move it a little on each new sheet, then flip.',
  text: 'The previous drawing shows through in red, like on a light table. Your drawings stay in this browser.',
  hint: 'Draw here',
  alt: 'Blank animation paper held in place by pegs.',
  // The first # is the sheet, the second one is the number of sheets.
  count: 'Sheet # of #',
  canvas: 'Drawing on sheet # of #',
  pencils: 'Pencil',
  inks: ['Graphite', 'Blue', 'Red', 'Rubber'],
  add: 'New sheet',
  earlier: 'Previous sheet',
  later: 'Next sheet',
  undo: 'Undo',
  remove: 'Remove sheet',
  flip: 'Flip',
  stop: 'Stop',
  example: 'Try the ball',
  save: 'Save as GIF',
  clear: 'Start over',
  saved: 'GIF saved.',
};

export const end = {
  nav: 'End',
  title: 'That’s my stack',
  text: 'If a project caught your eye, drop me a line. I’d love to hear your questions or corrections.',
  alt: 'A red ball rests on the ground line of the last sheet, with its path traced behind it in red pencil. A blue pencil lies on the paper.',
  source: 'Code for this page',
  licences: 'Fonts and licences',
};

export const sheet = {
  title: 'Exposure sheet',
  intro: 'Animators give each drawing a row. I’ve given each project one here.',
  back: 'Back to the cels',
  empty: 'No cels on the table yet. The first projects are on their way.',
  print: 'Print the slides',
  letters: 'Letter shortcuts',
  caption: 'Projects in slide order, with a fact and links for each',
  keys: [
    { keys: ['←', '→', 'Space'], action: 'move' },
    { keys: ['O'], action: 'sheet' },
    { keys: ['P'], action: 'present' },
    { keys: ['S'], action: 'sponsors at the end' },
    { keys: ['F'], action: 'full screen' },
    { keys: ['Esc'], action: 'close' },
  ],
};

export const columns = { scene: 'Scene', project: 'Project', fact: 'One fact', action: 'Action', links: 'Links' };

export const card = { scene: 'Scene', sceneMark: 'Sc.', of: 'of', limits: 'Limits.', stack: 'I used', sources: 'Figures from', sample: 'Sample cel' };

/** Short words on buttons, and what a screen reader says. */
export const labels = {
  skip: 'Skip to the cel',
  showcase: 'Showcase',
  print: 'Print',
  printFailed: 'A picture did not load. Press Print again.',
  // After the words of a link that leaves this page. Only a screen reader says it.
  newPage: ', opens in a new page',
  sheet: 'Exposure sheet',
  phoneSheet: 'Sheet',
  openSheet: 'Open exposure sheet',
  pageNav: 'Site',
  slideNav: 'Slides',
  openingCel: 'Title',
  closingCel: 'End of scene',
  // On a small phone only the first word shows.
  dark: 'Dark',
  light: 'Light',
  paper: 'paper',
  back: 'Back',
  next: 'Next',
  present: 'Present',
  leave: 'Exit presentation',
  full: 'Full screen',
  leaveFull: 'Exit full screen',
  pause: 'Pause',
  play: 'Play',
  goOn: 'Go on',
  loop: 'the loop',
  loopFor: ' of ',
  plainLoop: 'Watch the loop',
  // Three parts. On a phone the part in the middle does not show.
  skipOpening: ['Skip', ' the opening', ''],
  playOpening: ['Play', ' the opening', ' again'],
  portfolio: 'My portfolio',
  github: 'GitHub',
};

/** The credits after the last slide. They are off until the presenter turns them on. */
export const thanks = {
  title: 'Thank you',
  text: 'I’m grateful for the support of',
  // What the logos say. The name under the logo of WIA Nepal already says it.
  names: { eu: 'Funded by the European Union', udaan: 'UDAAN' },
  // The full names, as the EU Delegation to Nepal and the partners of the project write them.
  full: { eu: 'European Union', udaan: 'Unleashing Digital Acceleration and Ambition of Nepali Youth', wia: 'WIA Nepal' },
  // The sentence that the EU asks for beside its emblem.
  note: 'Views and opinions expressed are however those of the author only and do not necessarily reflect those of the European Union. Neither the European Union nor the granting authority can be held responsible for them.',
  // The words of the switch, with its state.
  toggle: 'Sponsors',
  on: 'on',
  off: 'off',
};

/** Words that only the printed slides show. # is the date. */
export const slides = {
  printed: 'Printed from wia.prashansa.com.np on #',
  frames: 'Four moments of the film',
  commit: 'Commit',
  record: 'Site and commit',
};

/** The words for shared links and search engines. */
export const ogAlt = 'Animation cels stacked on a lit table. On top is a pencil drawing of a bouncing ball.';

export const lost = {
  description: 'A missing drawing from my deck.',
  title: 'A cel is missing',
  text: 'I don’t have a cel at this address. The link may be old or mistyped.',
  back: 'Back to my light table',
  pageTitle: 'Page missing',
};

export const buttons: Record<string, string> = {
  site: 'Visit site',
  repo: 'Code on GitHub',
  lab: 'Try the lab',
  paper: 'Read the paper',
  talk: 'Watch talk',
  colab: 'Run in Colab',
};

/** Short names for the narrow columns of the exposure sheet. */
export const shortLinks: Record<string, string> = {
  site: 'Site', repo: 'Code', lab: 'Lab', paper: 'Paper', talk: 'Talk', colab: 'Colab',
};
