let appPromise;

module.exports = (req, res) => {
  if (!appPromise) {
    appPromise = import('../server/index.js').then((m) => m.default || m);
  }
  appPromise
    .then((app) => app(req, res))
    .catch((err) => {
      console.error('Lumen API boot error:', err);
      res.statusCode = 500;
      res.end('Internal Server Error');
    });
};
