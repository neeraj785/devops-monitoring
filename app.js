const express = require('express');
const client = require('prom-client');

const app = express();
const port = 3000;

// Prometheus metrics
const register = new client.Registry();
client.collectDefaultMetrics({ register });

// Custom metrics
const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register]
});

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route'],
  registers: [register]
});

// Health check flag (can be modified to simulate failures)
let isHealthy = true;
let isReady = true;

// Middleware for metrics
app.use((req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = (Date.now() - start) / 1000;
    httpRequestDuration.labels(req.method, req.route?.path || req.path).observe(duration);
    httpRequestsTotal.inc({ method: req.method, route: req.route?.path || req.path, status: res.statusCode });
  });
  
  next();
});

// Routes
app.get('/', (req, res) => {
  res.json({
    message: 'Hello from Kubernetes!',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get('/health', (req, res) => {
  if (isHealthy) {
    res.status(200).json({ status: 'healthy' });
  } else {
    res.status(503).json({ status: 'unhealthy' });
  }
});

app.get('/ready', (req, res) => {
  if (isReady) {
    res.status(200).json({ status: 'ready' });
  } else {
    res.status(503).json({ status: 'not ready' });
  }
});

app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (ex) {
    res.status(500).end(ex);
  }
});

// Endpoints to simulate failures (for testing)
app.post('/health/fail', (req, res) => {
  isHealthy = false;
  res.json({ message: 'Health check set to fail' });
});

app.post('/health/recover', (req, res) => {
  isHealthy = true;
  res.json({ message: 'Health check recovered' });
});

app.post('/ready/fail', (req, res) => {
  isReady = false;
  res.json({ message: 'Readiness check set to fail' });
});

app.post('/ready/recover', (req, res) => {
  isReady = true;
  res.json({ message: 'Readiness check recovered' });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Server running on port ${port}`);
  console.log(`Health check: http://localhost:${port}/health`);
  console.log(`Readiness check: http://localhost:${port}/ready`);
  console.log(`Metrics: http://localhost:${port}/metrics`);
});
