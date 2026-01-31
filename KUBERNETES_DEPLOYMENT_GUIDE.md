# Complete Guide: Deploy App to Kubernetes, Add Monitoring, and Test Failure Recovery

This guide provides step-by-step instructions from scratch to:
1. Deploy an application to Kubernetes
2. Add monitoring (Prometheus & Grafana)
3. Trigger failures and test recovery

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Step 1: Create a Sample Application](#step-1-create-a-sample-application)
3. [Step 2: Containerize the Application](#step-2-containerize-the-application)
4. [Step 3: Set Up Kubernetes Cluster](#step-3-set-up-kubernetes-cluster)
5. [Step 4: Deploy Application to Kubernetes](#step-4-deploy-application-to-kubernetes)
6. [Step 5: Add Monitoring with Prometheus](#step-5-add-monitoring-with-prometheus)
7. [Step 6: Add Grafana Dashboard](#step-6-add-grafana-dashboard)
8. [Step 7: Trigger Failures and Test Recovery](#step-7-trigger-failures-and-test-recovery)
9. [Cleanup](#cleanup)

---

## Prerequisites

### Required Software

1. **Docker Desktop** (includes Kubernetes)
   - Download: https://www.docker.com/products/docker-desktop
   - Enable Kubernetes in Docker Desktop settings

2. **kubectl** (Kubernetes command-line tool)
   - Windows: `choco install kubernetes-cli` or download from https://kubernetes.io/docs/tasks/tools/
   - Verify: `kubectl version --client`

3. **Helm** (package manager for Kubernetes)
   - Windows: `choco install kubernetes-helm`
   - Verify: `helm version`

4. **Git** (for cloning repositories)
   - Download: https://git-scm.com/download/win

---

## Step 1: Create a Sample Application

We'll create a simple Node.js web application with health check endpoints.

### 1.1 Create Project Directory

```bash
cd k8s-app-demo
```

### 1.2 Create Application Files

See `app.js` and `package.json` in the project directory.

### 1.3 Test Application Locally

```bash
npm install
node app.js
```

Visit `http://localhost:3000` in your browser. You should see "Hello from Kubernetes!" message.

---

## Step 2: Containerize the Application

### 2.1 Create Dockerfile

See `Dockerfile` in the project directory.

### 2.2 Build Docker Image

```bash
# Build the image
docker build -t my-k8s-app:1.0.0 .

# Test the container locally
docker run -p 3000:3000 my-k8s-app:1.0.0

# Verify it works
curl http://localhost:3000
```

### 2.3 (Optional) Push to Docker Hub or Container Registry

If you want to use a remote registry:

```bash
# Login to Docker Hub
docker login

# Tag the image
docker tag my-k8s-app:1.0.0 your-username/my-k8s-app:1.0.0

# Push to registry
docker push your-username/my-k8s-app:1.0.0
```

**Note**: For local testing, we can use the image directly or load it into minikube/kind.

---

## Step 3: Set Up Kubernetes Cluster

### 3.1 Enable Kubernetes in Docker Desktop

1. Open Docker Desktop
2. Go to Settings → Kubernetes
3. Check "Enable Kubernetes"
4. Click "Apply & Restart"

### 3.2 Verify Kubernetes is Running

```bash
# Check cluster status
kubectl cluster-info

# Verify nodes
kubectl get nodes

# Check kubectl can communicate with cluster
kubectl get pods --all-namespaces
```

### 3.3 (Alternative) Using Minikube

If not using Docker Desktop:

```bash
# Install minikube
choco install minikube

# Start minikube
minikube start

# Use minikube docker environment
minikube docker-env
# Follow the instructions to set Docker environment
```

---

## Step 4: Deploy Application to Kubernetes

### 4.1 Create Kubernetes Deployment

See `k8s/deployment.yaml` in the project directory.

### 4.2 Create Service

See `k8s/service.yaml` in the project directory.

### 4.3 Apply Kubernetes Manifests

```bash
# Create namespace (optional but recommended)
kubectl create namespace app-demo

# Deploy application
kubectl apply -f k8s/deployment.yaml -n app-demo
kubectl apply -f k8s/service.yaml -n app-demo

# Verify deployment
kubectl get pods -n app-demo
kubectl get services -n app-demo
```

### 4.4 Access the Application

#### Using Port Forwarding (for local testing)

```bash
# Forward local port to service
kubectl port-forward -n app-demo service/my-k8s-app-service 3000:3000

# In another terminal, test the app
curl http://localhost:3000
```

#### Using LoadBalancer (if available)

```bash
# Get external IP
kubectl get services -n app-demo

# Access via external IP
curl http://EXTERNAL-IP:3000
```

#### Using NodePort (alternative)

If LoadBalancer isn't available, use NodePort service type.

---

## Step 5: Add Monitoring with Prometheus

### 5.1 Install Prometheus Operator (using Helm)

```bash
# Add Prometheus Helm repository
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

# Install kube-prometheus-stack
helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --create-namespace \
  --set prometheus.service.type=NodePort \
  --set grafana.service.type=NodePort

# Wait for pods to be ready
kubectl wait --for=condition=ready pod -l app.kubernetes.io/name=prometheus -n monitoring --timeout=300s
```

### 5.2 Expose Prometheus Service

```bash
# Check Prometheus service
kubectl get svc -n monitoring

# Port forward to access Prometheus UI
kubectl port-forward -n monitoring svc/prometheus-kube-prometheus-prometheus 9090:9090
```

Access Prometheus UI at: `http://localhost:9090`

### 5.3 Add Metrics Endpoint to Application

The application already includes a `/metrics` endpoint (see `app.js`).

### 5.4 Create ServiceMonitor for Prometheus

See `k8s/servicemonitor.yaml` in the project directory.

```bash
# Apply ServiceMonitor
kubectl apply -f k8s/servicemonitor.yaml -n app-demo
```

### 5.5 Verify Metrics Collection

1. Open Prometheus UI: `http://localhost:9090`
2. Go to Status → Targets
3. Verify `my-k8s-app-metrics` is showing as UP
4. Query metrics: In Prometheus, try querying `http_requests_total`

---

## Step 6: Add Grafana Dashboard

### 6.1 Access Grafana

```bash
# Get Grafana admin password
kubectl get secret --namespace monitoring prometheus-grafana -o jsonpath="{.data.admin-password}" | base64 -d

# Port forward Grafana
kubectl port-forward -n monitoring svc/prometheus-grafana 3001:80
```

Access Grafana at: `http://localhost:3001`
- Username: `admin`
- Password: (from command above)

### 6.2 Add Prometheus Data Source

1. Log in to Grafana
2. Go to Configuration → Data Sources
3. Click "Add data source"
4. Select "Prometheus"
5. URL: `http://prometheus-kube-prometheus-prometheus.monitoring.svc:9090`
6. Click "Save & Test"

### 6.3 Create Dashboard

1. Go to Dashboards → New → New Dashboard
2. Add a new panel
3. Query: `rate(http_requests_total[5m])`
4. Visualization: Graph
5. Save dashboard

Or import the dashboard from `k8s/grafana-dashboard.json`

---

## Step 7: Trigger Failures and Test Recovery

### 7.1 Test Pod Failure Recovery

```bash
# Check current pods
kubectl get pods -n app-demo

# Delete a pod manually
kubectl delete pod <pod-name> -n app-demo

# Watch Kubernetes recreate it
kubectl get pods -n app-demo -w

# Verify new pod is running
kubectl get pods -n app-demo
```

**Expected Result**: Kubernetes automatically creates a new pod to maintain desired replica count.

### 7.2 Test Liveness Probe Failure

The application has a `/health` endpoint. To simulate a failure:

```bash
# Get a pod name
$POD_NAME = (kubectl get pods -n app-demo -o jsonpath='{.items[0].metadata.name}')

# Exec into the pod
kubectl exec -it $POD_NAME -n app-demo -- sh
```

Inside the pod, stop the application or modify the health endpoint to return error.

**Expected Result**: Kubernetes detects liveness probe failure and restarts the pod.

### 7.3 Test Readiness Probe Failure

```bash
# Temporarily make /ready endpoint fail
$POD_NAME = (kubectl get pods -n app-demo -o jsonpath='{.items[0].metadata.name}')
kubectl exec -it $POD_NAME -n app-demo -- sh
# Inside pod, you can stop the app or modify code
```

**Expected Result**: Pod is removed from service endpoints until ready.

### 7.4 Test Resource Limits (OOM Kill)

See `k8s/deployment-with-resources.yaml` for resource limits.

```bash
# Apply deployment with strict memory limits
kubectl apply -f k8s/deployment-with-resources.yaml -n app-demo

# Monitor pod restarts
kubectl get pods -n app-demo -w
```

### 7.5 Test Node Failure (Simulation)

```bash
# Cordon a node (prevent new pods)
kubectl cordon <node-name>

# Drain the node (evict existing pods)
kubectl drain <node-name> --ignore-daemonsets --delete-emptydir-data

# Verify pods are rescheduled to other nodes
kubectl get pods -n app-demo -o wide

# Uncordon the node when done
kubectl uncordon <node-name>
```

### 7.6 Test Horizontal Pod Autoscaling (HPA)

```bash
# Install metrics-server if not already installed
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml

# Create HPA
kubectl autoscale deployment my-k8s-app-deployment -n app-demo --cpu-percent=50 --min=2 --max=5

# Check HPA status
kubectl get hpa -n app-demo

# Generate load (in another terminal)
kubectl run -i --tty load-generator --rm --image=busybox --restart=Never -n app-demo -- /bin/sh
# Inside the container:
# while true; do wget -q -O- http://my-k8s-app-service.app-demo.svc.cluster.local:3000; done

# Watch HPA scale up
kubectl get hpa -n app-demo -w
kubectl get pods -n app-demo -w
```

**Expected Result**: HPA scales pods based on CPU usage.

### 7.7 Monitor Recovery in Grafana

1. Open Grafana dashboard
2. Watch metrics during failures
3. Observe:
   - Pod restarts
   - Request rates
   - Error rates
   - Response times

---

## Cleanup

### Remove Application

```bash
kubectl delete -f k8s/servicemonitor.yaml -n app-demo
kubectl delete -f k8s/service.yaml -n app-demo
kubectl delete -f k8s/deployment.yaml -n app-demo
kubectl delete namespace app-demo
```

### Remove Monitoring

```bash
helm uninstall prometheus -n monitoring
kubectl delete namespace monitoring
```

### Stop Kubernetes

**Docker Desktop**: Disable Kubernetes in settings.

**Minikube**: `minikube stop` or `minikube delete`

---

## Troubleshooting

### Common Issues

1. **Pods in Pending state**
   ```bash
   kubectl describe pod <pod-name> -n app-demo
   ```

2. **Image pull errors**
   - Ensure image exists locally or in accessible registry
   - Check image pull secrets if using private registry

3. **Service not accessible**
   ```bash
   kubectl get endpoints -n app-demo
   kubectl logs <pod-name> -n app-demo
   ```

4. **Prometheus not scraping metrics**
   ```bash
   kubectl get servicemonitor -n app-demo
   kubectl describe servicemonitor my-k8s-app-metrics -n app-demo
   ```

---

## Next Steps

- Add persistent storage for stateful applications
- Implement service mesh (Istio/Linkerd)
- Set up CI/CD pipelines
- Add network policies for security
- Implement distributed tracing (Jaeger)
- Add log aggregation (ELK stack)

---

## Quick Reference Commands

```bash
# Get pods
kubectl get pods -n app-demo

# Get services
kubectl get svc -n app-demo

# View logs
kubectl logs -f <pod-name> -n app-demo

# Describe resource
kubectl describe pod <pod-name> -n app-demo

# Exec into pod
kubectl exec -it <pod-name> -n app-demo -- sh

# Port forward
kubectl port-forward svc/<service-name> -n <namespace> <local-port>:<service-port>

# Get all resources in namespace
kubectl get all -n app-demo
```

---

**End of Guide**
