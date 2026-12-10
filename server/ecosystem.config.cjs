module.exports = {
  apps: [
    {
      name: 'matchdrawer-api',
      cwd: __dirname,
      script: 'dist/main.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        APP_ENV: 'production',
      },
      max_memory_restart: '400M',
      time: true,
    },
  ],
}
