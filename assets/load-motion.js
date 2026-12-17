// The same motion runs on a server and when index.html is opened from disk.
// Chromium blocks local ES-module imports, so the file version loads classic bundles.
(() => {
  const fromDisk = location.protocol === 'file:';
  const sources = fromDisk
    ? ['assets/offline/entrance.js', 'assets/offline/chapters.js']
    : ['assets/motion/motion.js', 'assets/moments/moments.js'];
  for (const src of sources) {
    const script = document.createElement('script');
    if (!fromDisk) script.type = 'module';
    script.src = src;
    document.head.append(script);
  }
})();
