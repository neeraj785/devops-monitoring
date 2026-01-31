# Next Steps After Pushing to Git Repository

Since you've already pushed your code to your git repository, follow these steps in order:

## 📋 Prerequisites Check

### Step 1: Verify Required Software is Installed

Check if you have the following installed:

```powershell
# Check Docker
docker --version

# Check Kubernetes (kubectl)
kubectl version --client

# Check Helm
helm version

# Check Node.js (for local testing)
node --version
npm --version
```

**If any are missing, install them:**
- **Docker Desktop**: https://www.docker.com/products/docker-desktop (includes Kubernetes)
- **kubectl**: `choco install kubernetes-cli` or download from https://kubernetes.io/docs/tasks/tools/
- **Helm**: `choco install kubernetes-helm`
- **Node.js**: https://nodejs.org/

---

## 🚀 Deployment Steps (In Order)

### Step 2: Clone/Pull Your Repository (if needed)

If you're on a different machine or want a fresh copy:

```powershell
# Clone your repository
git clone <your-repo-url>
cd k8s-app-demo
```

Or if you already have it:

```powershell
cd C:\Users\ADMIN\k8s-app-demo
git pull
```

---

### Step 3: Build Docker Image

```powershell
# Navigate to project directory
cd k8s-app-demo

# Build the Docker image
docker build -t my-k8s-app:1.0.0 .

# (Optional) Test the container locally
docker run -d -p 3000:3000 --name test-app my-k8s-app:1.0.0
# Test it: Open browser to http://localhost:3000
# Stop test container: docker stop test-app && docker rm test-app
```

**Important**: If you plan to use the image in Kubernetes on a different machine or cluster, you'll need to:
- Push to Docker Hub or another registry
- Update `k8s/deployment.yaml` to use the registry image path

---

### Step 4: Set Up Kubernetes Cluster

#### Option A: Docker Desktop Kubernetes (Recommended for Local Development)

1. Open **Docker Desktop**
2. Go to **Settings** → **Kubernetes**
3. Check **"Enable Kubernetes"**
4. Click **"Apply & Restart"**
5. Wait for Kubernetes to start (green indicator in bottom right)

Verify Kubernetes is running:

```powershell
kubectl cluster-info
kubectl get nodes
```

#### Option B: Use Existing Kubernetes Cluster

If you already have a cluster (cloud or on-premises), configure kubectl to use it:

```powershell
# Configure kubectl context (example for cloud providers)
# AWS: aws eks update-kubeconfig --region <region> --name <cluster-name>
# Azure: az aks get-credentials --resource-group <rg> --name <cluster-name>
# GCP: gcloud container clusters get-credentials <cluster-name> --zone <zone>
```

---

### Step 5: Deploy Application to Kubernetes

```powershell
# Create namespace
kubectl create namespace app-demo

# Deploy the application
kubectl apply -f k8s/deployment.yaml -n app-demo

# Deploy the service
kubectl apply -f k8s/service.yaml -n app-demo

# Verify deployment
kubectl get pods -n app-demo
kubectl get services -n app-demo

# Wait for pods to be ready (should see "Running" status)
kubectl wait --for=condition=ready pod -l app=my-k8s-app -n app-demo --timeout=120s
```

**Check pod status:**

```powershell
kubectl get pods -n app-demo
kubectl describe pod <pod-name> -n app-demo  # If pods are not running
```

---

### Step 6: Access Your Application

#### Using Port Forwarding (Local Testing)

```powershell
# Port forward the service
kubectl port-forward -n app-demo service/my-k8s-app-service 3000:3000
```

Then open: `http://localhost:3000` in your browser

#### Using LoadBalancer/NodePort

```powershell
# Get service details
kubectl get svc -n app-demo

# If using NodePort or LoadBalancer, use the external IP/port shown
```

---

### Step 7: Add Monitoring with Prometheus

```powershell
# Add Prometheus Helm repository
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

# Install Prometheus Stack
helm install prometheus prometheus-community/kube-prometheus-stack `
  --namespace monitoring `
  --create-namespace `
  --set prometheus.service.type=NodePort `
  --set grafana.service.type=NodePort

# Wait for Prometheus to be ready (may take a few minutes)
kubectl wait --for=condition=ready pod -l app.kubernetes.io/name=prometheus -n monitoring --timeout=300s
```

**Access Prometheus UI:**

```powershell
# Get Prometheus port
kubectl get svc -n monitoring

# Port forward Prometheus (if needed)
kubectl port-forward -n monitoring svc/prometheus-kube-prometheus-prometheus 9090:9090
```

Access at: `http://localhost:9090`

---

### Step 8: Configure ServiceMonitor for Metrics Scraping

```powershell
# Deploy ServiceMonitor so Prometheus can scrape your app metrics
kubectl apply -f k8s/servicemonitor.yaml -n app-demo

# Verify ServiceMonitor is created
kubectl get servicemonitor -n app-demo

# Check if Prometheus is scraping (in Prometheus UI: Status → Targets)
```

---

### Step 9: Set Up Grafana Dashboard

```powershell
# Get Grafana admin password
$GRAFANA_PASSWORD = kubectl get secret --namespace monitoring prometheus-grafana -o jsonpath="{.data.admin-password}"
[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($GRAFANA_PASSWORD))

# Port forward Grafana
kubectl port-forward -n monitoring svc/prometheus-grafana 3001:80
```

Access Grafana at: `http://localhost:3001`
- Username: `admin`
- Password: (from command above)

**Add Prometheus Data Source:**
1. Login to Grafana
2. Go to **Configuration** → **Data Sources**
3. Click **"Add data source"**
4. Select **"Prometheus"**
5. URL: `http://prometheus-kube-prometheus-prometheus.monitoring.svc:9090`
6. Click **"Save & Test"**

**Create Dashboard:**
1. Go to **Dashboards** → **New** → **New Dashboard**
2. Add a new panel
3. Query: `rate(http_requests_total[5m])`
4. Visualization: **Graph**
5. Save dashboard

---

### Step 10: Test Failures and Recovery

#### Test 1: Pod Failure Recovery

```powershell
# Get pod name
$POD_NAME = (kubectl get pods -n app-demo -o jsonpath='{.items[0].metadata.name}')

# Delete a pod
kubectl delete pod $POD_NAME -n app-demo

# Watch Kubernetes recreate it
kubectl get pods -n app-demo -w
```

**Expected**: New pod should be created automatically.

#### Test 2: Simulate Health Check Failure

```powershell
# Port forward to access the app (if not already done)
kubectl port-forward -n app-demo service/my-k8s-app-service 3000:3000

# In another terminal, simulate health failure
Invoke-WebRequest -Uri http://localhost:3000/health/fail -Method POST

# Watch pods - Kubernetes will restart after 3 failed health checks
kubectl get pods -n app-demo -w

# Recover
Invoke-WebRequest -Uri http://localhost:3000/health/recover -Method POST
```

#### Test 3: Monitor in Grafana

1. Open Grafana dashboard
2. Watch metrics during failures
3. Observe pod restarts, request rates, error rates

---

## 🔍 Verification Checklist

After completing all steps, verify:

- [ ] Application pods are running (`kubectl get pods -n app-demo`)
- [ ] Application is accessible (`http://localhost:3000` via port-forward)
- [ ] Prometheus is running (`kubectl get pods -n monitoring`)
- [ ] Prometheus can scrape app metrics (check Targets in Prometheus UI)
- [ ] Grafana is accessible (`http://localhost:3001`)
- [ ] Grafana has Prometheus data source configured
- [ ] Pods recover from failures automatically
- [ ] Metrics are visible in Grafana dashboard

---

## 🛠️ Troubleshooting

### Pods Not Starting

```powershell
# Check pod logs
kubectl logs <pod-name> -n app-demo

# Describe pod for events
kubectl describe pod <pod-name> -n app-demo

# Check if image pull is working
kubectl get events -n app-demo --sort-by='.lastTimestamp'
```

### Prometheus Not Scraping Metrics

```powershell
# Verify ServiceMonitor
kubectl get servicemonitor -n app-demo
kubectl describe servicemonitor my-k8s-app-metrics -n app-demo

# Check if service has correct labels
kubectl get svc -n app-demo --show-labels

# Verify Prometheus can reach the service
kubectl get endpoints -n app-demo
```

### Service Not Accessible

```powershell
# Check service endpoints
kubectl get endpoints -n app-demo

# Check service details
kubectl describe svc my-k8s-app-service -n app-demo

# Verify pods are ready
kubectl get pods -n app-demo
```

---

## 📚 Additional Resources

- Full detailed guide: `KUBERNETES_DEPLOYMENT_GUIDE.md`
- Quick reference: `README.md`

---

## 🧹 Cleanup (When Done Testing)

```powershell
# Remove application
kubectl delete -f k8s/servicemonitor.yaml -n app-demo
kubectl delete -f k8s/service.yaml -n app-demo
kubectl delete -f k8s/deployment.yaml -n app-demo
kubectl delete namespace app-demo

# Remove monitoring (optional)
helm uninstall prometheus -n monitoring
kubectl delete namespace monitoring
```

---

**You're all set! Follow these steps in order to deploy your application with monitoring and test failure recovery.**
