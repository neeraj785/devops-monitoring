# Kubernetes Application Demo

This project demonstrates deploying a Node.js application to Kubernetes with monitoring, and testing failure recovery scenarios.

## Project Structure

```
k8s-app-demo/
├── app.js                          # Node.js application
├── package.json                    # Node.js dependencies
├── Dockerfile                      # Docker image configuration
├── k8s/                           # Kubernetes manifests
│   ├── deployment.yaml            # Main deployment
│   ├── service.yaml               # Service configuration
│   ├── servicemonitor.yaml       # Prometheus ServiceMonitor
│   └── deployment-with-resources.yaml  # Deployment with strict resource limits
├── KUBERNETES_DEPLOYMENT_GUIDE.md # Complete step-by-step guide
└── README.md                      # This file
```

## Quick Start

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Test Locally**
   ```bash
   node app.js
   # Visit http://localhost:3000
   ```

3. **Build Docker Image**
   ```bash
   docker build -t my-k8s-app:1.0.0 .
   ```

4. **Deploy to Kubernetes**
   ```bash
   kubectl create namespace app-demo
   kubectl apply -f k8s/deployment.yaml -n app-demo
   kubectl apply -f k8s/service.yaml -n app-demo
   ```

5. **Access Application**
   ```bash
   kubectl port-forward -n app-demo service/my-k8s-app-service 3000:3000
   ```

## Application Endpoints

- `GET /` - Main endpoint
- `GET /health` - Health check (liveness probe)
- `GET /ready` - Readiness check (readiness probe)
- `GET /metrics` - Prometheus metrics endpoint
- `POST /health/fail` - Simulate health check failure
- `POST /health/recover` - Recover health check
- `POST /ready/fail` - Simulate readiness failure
- `POST /ready/recover` - Recover readiness

## Monitoring

See `KUBERNETES_DEPLOYMENT_GUIDE.md` for detailed instructions on setting up Prometheus and Grafana monitoring.

## Testing Failures

The application includes endpoints to simulate failures for testing Kubernetes recovery mechanisms:

1. **Test Health Check Failure**
   ```bash
   curl -X POST http://localhost:3000/health/fail
   # Kubernetes will restart the pod after 3 failures
   ```

2. **Test Readiness Failure**
   ```bash
   curl -X POST http://localhost:3000/ready/fail
   # Pod will be removed from service endpoints
   ```

## Documentation

For complete step-by-step instructions, see [KUBERNETES_DEPLOYMENT_GUIDE.md](KUBERNETES_DEPLOYMENT_GUIDE.md)
