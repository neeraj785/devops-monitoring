# Complete Guide: Deploy App to Kubernetes on AWS EC2 - From Scratch to End

This guide provides step-by-step instructions to deploy your application to Kubernetes running on an AWS EC2 instance, including monitoring and failure testing.

---

## Table of Contents

1. [Prerequisites & Planning](#prerequisites--planning)
2. [Step 1: Launch AWS EC2 Instance](#step-1-launch-aws-ec2-instance)
3. [Step 2: Connect to EC2 Instance](#step-2-connect-to-ec2-instance)
4. [Step 3: Install Prerequisites on EC2](#step-3-install-prerequisites-on-ec2)
5. [Step 4: Set Up Kubernetes on EC2](#step-4-set-up-kubernetes-on-ec2)
6. [Step 5: Clone Repository and Build Docker Image](#step-5-clone-repository-and-build-docker-image)
7. [Step 6: Push Image to Container Registry](#step-6-push-image-to-container-registry)
8. [Step 7: Deploy Application to Kubernetes](#step-7-deploy-application-to-kubernetes)
9. [Step 8: Configure Networking and Access](#step-8-configure-networking-and-access)
10. [Step 9: Add Monitoring with Prometheus](#step-9-add-monitoring-with-prometheus)
11. [Step 10: Set Up Grafana Dashboard](#step-10-set-up-grafana-dashboard)
12. [Step 11: Test Failures and Recovery](#step-11-test-failures-and-recovery)
13. [Cleanup](#cleanup)

---

## Prerequisites & Planning

### What You Need Before Starting

1. **AWS Account** with appropriate permissions
   - EC2 permissions
   - IAM permissions (for ECR if using it)
   - Ability to create security groups

2. **Local Machine Requirements** (for connecting to EC2)
   - SSH client (PuTTY on Windows, or native SSH)
   - AWS CLI (optional but recommended)

3. **Repository Access**
   - Your git repository URL
   - Access credentials (SSH key or HTTPS token)

### Architecture Overview

- **EC2 Instance**: Single Ubuntu/Amazon Linux instance running Kubernetes
- **Kubernetes**: k3s (lightweight Kubernetes) or kubeadm
- **Container Registry**: AWS ECR or Docker Hub
- **Networking**: Security groups to allow traffic on ports 3000, 9090, 3001

### EC2 Instance Requirements

- **Instance Type**: t3.medium or larger (minimum 2 vCPU, 4GB RAM)
- **OS**: Ubuntu 22.04 LTS or Amazon Linux 2023
- **Storage**: 20GB minimum
- **Security Group**: Allow SSH (22), HTTP (3000), Prometheus (9090), Grafana (3001)

---

## Step 1: Launch AWS EC2 Instance

### 1.1 Create EC2 Instance via AWS Console

1. **Log in to AWS Console**
   - Go to https://console.aws.amazon.com
   - Navigate to **EC2** → **Instances**

2. **Launch Instance**
   - Click **"Launch Instance"**
   - **Name**: `k8s-deployment-server`

3. **Choose Amazon Machine Image (AMI)**
   - **Ubuntu Server 22.04 LTS** (recommended)
   - Or **Amazon Linux 2023**

4. **Choose Instance Type**
   - **t3.medium** or larger (recommended: **t3.large**)
   - Minimum: 2 vCPU, 4GB RAM

5. **Configure Key Pair**
   - Select existing key pair or create new one
   - **Save the `.pem` file** - you'll need it to SSH

6. **Configure Security Group**
   - **Name**: `k8s-deployment-sg`
   - **Rules**:
     | Type | Protocol | Port Range | Source |
     |------|----------|------------|--------|
     | SSH | TCP | 22 | Your IP (0.0.0.0/0 for anywhere - less secure) |
     | Custom TCP | TCP | 3000 | 0.0.0.0/0 (Application) |
     | Custom TCP | TCP | 9090 | Your IP (Prometheus) |
     | Custom TCP | TCP | 3001 | Your IP (Grafana) |
     | All Traffic | All | All | 0.0.0.0/0 (For Kubernetes pods communication) |

7. **Configure Storage**
   - **Size**: 20GB minimum (30GB recommended)
   - **Volume Type**: gp3

8. **Review and Launch**
   - Review settings
   - Click **"Launch Instance"**

9. **Note the Public IP Address**
   - After instance starts, note the **Public IPv4 address**
   - Example: `54.123.45.67`

### 1.2 Alternative: Launch via AWS CLI

```bash
# Create security group
aws ec2 create-security-group \
  --group-name k8s-deployment-sg \
  --description "Security group for Kubernetes deployment"

# Add SSH rule
aws ec2 authorize-security-group-ingress \
  --group-name k8s-deployment-sg \
  --protocol tcp \
  --port 22 \
  --cidr 0.0.0.0/0

# Add application port
aws ec2 authorize-security-group-ingress \
  --group-name k8s-deployment-sg \
  --protocol tcp \
  --port 3000 \
  --cidr 0.0.0.0/0

# Launch instance
aws ec2 run-instances \
  --image-id ami-0c55b159cbfafe1f0 \
  --instance-type t3.medium \
  --key-name your-key-name \
  --security-groups k8s-deployment-sg \
  --user-data file://ec2-setup.sh
```

---

## Step 2: Connect to EC2 Instance

### 2.1 Connect via SSH (Linux/Mac/Git Bash)

```bash
# Change permissions on key file
chmod 400 /path/to/your-key.pem

# Connect to EC2 instance
ssh -i /path/to/your-key.pem ubuntu@<PUBLIC_IP>
# For Amazon Linux: ssh -i /path/to/your-key.pem ec2-user@<PUBLIC_IP>
```

### 2.2 Connect via PuTTY (Windows)

1. **Convert .pem to .ppk**
   - Open PuTTYgen
   - Load your `.pem` file
   - Save private key as `.ppk`

2. **Connect via PuTTY**
   - Host: `ubuntu@<PUBLIC_IP>` (or `ec2-user@<PUBLIC_IP>` for Amazon Linux)
   - Connection → SSH → Auth → Browse for `.ppk` file
   - Click **Open**

### 2.3 Connect via AWS Systems Manager Session Manager (Alternative)

If you don't want to manage SSH keys, use AWS Systems Manager:

```bash
# Install SSM plugin on local machine
# Then connect
aws ssm start-session --target <instance-id>
```

---

## Step 3: Install Prerequisites on EC2

Once connected to EC2, run these commands to install all prerequisites.

### 3.1 Update System Packages

**For Ubuntu:**

```bash
sudo apt-get update
sudo apt-get upgrade -y
```

**For Amazon Linux:**

```bash
sudo yum update -y
```

### 3.2 Install Docker

**For Ubuntu:**

```bash
# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Add current user to docker group (to run docker without sudo)
sudo usermod -aG docker $USER

# Start and enable Docker
sudo systemctl start docker
sudo systemctl enable docker

# Verify Docker installation
docker --version

# Log out and log back in for group changes to take effect
exit
# SSH back in
```

**For Amazon Linux:**

```bash
sudo yum install docker -y
sudo systemctl start docker
sudo systemctl enable docker
sudo usermod -aG docker $USER
newgrp docker
docker --version
```

### 3.3 Install kubectl

```bash
# Download kubectl
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"

# Make it executable
chmod +x kubectl

# Move to PATH
sudo mv kubectl /usr/local/bin/

# Verify installation
kubectl version --client
```

### 3.4 Install Helm

```bash
# Download Helm
curl https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash

# Verify installation
helm version
```

### 3.5 Install Git

**For Ubuntu:**

```bash
sudo apt-get install git -y
```

**For Amazon Linux:**

```bash
sudo yum install git -y
```

### 3.6 Install AWS CLI (Optional - if using ECR)

```bash
# For Ubuntu/Amazon Linux
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install

# Configure AWS CLI (if using ECR)
aws configure
```

---

## Step 4: Set Up Kubernetes on EC2

We'll use **k3s** (lightweight Kubernetes) which is perfect for single-node deployments.

### 4.1 Install k3s

```bash
# Install k3s
curl -sfL https://get.k3s.io | sh -

# Wait for k3s to start
sudo systemctl status k3s

# Set up kubectl to use k3s
mkdir -p ~/.kube
sudo cp /etc/rancher/k3s/k3s.yaml ~/.kube/config
sudo chown $USER:$USER ~/.kube/config

# Set KUBECONFIG environment variable
export KUBECONFIG=~/.kube/config
echo 'export KUBECONFIG=~/.kube/config' >> ~/.bashrc

# Verify Kubernetes is running
kubectl cluster-info
kubectl get nodes
```

**Expected Output:**
```
NAME       STATUS   ROLES                  AGE   VERSION
<hostname> Ready    control-plane,master   1m    v1.xx.x+k3s1
```

### 4.2 (Alternative) Install Kubernetes using kubeadm

If you prefer kubeadm for a full Kubernetes installation:

```bash
# Install kubeadm, kubelet, kubectl
sudo apt-get update
sudo apt-get install -y apt-transport-https ca-certificates curl

curl -fsSL https://packages.cloud.google.com/apt/doc/apt-key.gpg | sudo gpg --dearmor -o /usr/share/keyrings/kubernetes-archive-keyring.gpg

echo "deb [signed-by=/usr/share/keyrings/kubernetes-archive-keyring.gpg] https://apt.kubernetes.io/ kubernetes-xenial main" | sudo tee /etc/apt/sources.list.d/kubernetes.list

sudo apt-get update
sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl

# Initialize kubeadm (for single-node cluster)
sudo kubeadm init --pod-network-cidr=10.244.0.0/16

# Set up kubectl
mkdir -p $HOME/.kube
sudo cp -i /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config

# Install network plugin (Flannel)
kubectl apply -f https://github.com/flannel-io/flannel/releases/latest/download/kube-flannel.yml

# Remove taint to allow pods on master node
kubectl taint nodes --all node-role.kubernetes.io/control-plane-
```

---

## Step 5: Clone Repository and Build Docker Image

### 5.1 Clone Your Repository

```bash
# Clone your repository
cd ~
git clone <your-repo-url> k8s-app-demo
cd k8s-app-demo

# Or if using HTTPS with credentials
git clone https://<username>:<token>@github.com/username/k8s-app-demo.git
cd k8s-app-demo
```

### 5.2 Verify Files

```bash
ls -la
# Should see: app.js, package.json, Dockerfile, k8s/ directory
```

### 5.3 Build Docker Image

```bash
# Build the Docker image
docker build -t my-k8s-app:1.0.0 .

# Verify image was created
docker images | grep my-k8s-app

# Test the container locally (optional)
docker run -d -p 3000:3000 --name test-app my-k8s-app:1.0.0
curl http://localhost:3000
docker stop test-app && docker rm test-app
```

---

## Step 6: Push Image to Container Registry

### Option A: Use AWS ECR (Recommended for AWS)

```bash
# Get AWS account ID
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
AWS_REGION="us-east-1"  # Change to your region

# Create ECR repository
aws ecr create-repository --repository-name my-k8s-app --region $AWS_REGION

# Login to ECR
aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com

# Tag image for ECR
docker tag my-k8s-app:1.0.0 $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/my-k8s-app:1.0.0

# Push image to ECR
docker push $AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/my-k8s-app:1.0.0

# Save the image URI
ECR_IMAGE_URI="$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/my-k8s-app:1.0.0"
echo "ECR Image URI: $ECR_IMAGE_URI"
```

### Option B: Use Docker Hub

```bash
# Login to Docker Hub
docker login

# Tag image
docker tag my-k8s-app:1.0.0 your-dockerhub-username/my-k8s-app:1.0.0

# Push image
docker push your-dockerhub-username/my-k8s-app:1.0.0

# Save the image URI
DOCKERHUB_IMAGE_URI="your-dockerhub-username/my-k8s-app:1.0.0"
echo "Docker Hub Image URI: $DOCKERHUB_IMAGE_URI"
```

### Option C: Use Local Image (For Single Node k3s)

If using k3s on the same node, you can use local images:

```bash
# Import image to k3s
sudo k3s ctr images import my-k8s-app:1.0.0

# Or save and load
docker save my-k8s-app:1.0.0 > my-k8s-app.tar
sudo k3s ctr images import my-k8s-app.tar
```

**Note**: You'll need to update the deployment YAML to use the appropriate image URI based on your choice.

---

## Step 7: Deploy Application to Kubernetes

### 7.1 Update Deployment YAML with Image URI

Edit `k8s/deployment.yaml` to use your image:

```bash
# If using ECR
sed -i "s|image: my-k8s-app:1.0.0|image: $ECR_IMAGE_URI|g" k8s/deployment.yaml

# If using Docker Hub
sed -i "s|image: my-k8s-app:1.0.0|image: $DOCKERHUB_IMAGE_URI|g" k8s/deployment.yaml

# If using local image with k3s, change imagePullPolicy
sed -i 's|imagePullPolicy: IfNotPresent|imagePullPolicy: Never|g' k8s/deployment.yaml
```

Or manually edit `k8s/deployment.yaml`:

```yaml
spec:
  containers:
  - name: my-k8s-app
    image: <your-image-uri>  # Replace with ECR or Docker Hub URI
    imagePullPolicy: IfNotPresent  # Use "Never" for local images
```

### 7.2 Create Namespace

```bash
kubectl create namespace app-demo
```

### 7.3 Deploy Application

```bash
# Deploy the application
kubectl apply -f k8s/deployment.yaml -n app-demo

# Deploy the service
kubectl apply -f k8s/service.yaml -n app-demo

# Verify deployment
kubectl get pods -n app-demo
kubectl get services -n app-demo

# Wait for pods to be ready
kubectl wait --for=condition=ready pod -l app=my-k8s-app -n app-demo --timeout=120s

# Check pod logs if needed
kubectl logs -f <pod-name> -n app-demo
```

### 7.4 Troubleshoot Pod Issues

If pods are not starting:

```bash
# Describe pod to see events
kubectl describe pod <pod-name> -n app-demo

# Check pod logs
kubectl logs <pod-name> -n app-demo

# Check events
kubectl get events -n app-demo --sort-by='.lastTimestamp'
```

---

## Step 8: Configure Networking and Access

### 8.1 Change Service Type to NodePort (If LoadBalancer doesn't work)

Since we don't have a cloud LoadBalancer, we'll use NodePort:

```bash
# Edit service.yaml to use NodePort
cat > k8s/service.yaml <<EOF
apiVersion: v1
kind: Service
metadata:
  name: my-k8s-app-service
  labels:
    app: my-k8s-app
spec:
  type: NodePort
  ports:
  - port: 3000
    targetPort: 3000
    nodePort: 30000
    protocol: TCP
    name: http
  selector:
    app: my-k8s-app
EOF

# Apply updated service
kubectl apply -f k8s/service.yaml -n app-demo

# Get the NodePort
kubectl get svc -n app-demo
```

### 8.2 Update Security Group for NodePort

If using NodePort (e.g., 30000), add rule to security group:

```bash
# Via AWS CLI
aws ec2 authorize-security-group-ingress \
  --group-name k8s-deployment-sg \
  --protocol tcp \
  --port 30000 \
  --cidr 0.0.0.0/0
```

Or via AWS Console:
- Go to EC2 → Security Groups → `k8s-deployment-sg`
- Add inbound rule: Port `30000`, Source `0.0.0.0/0`

### 8.3 Access Your Application

```bash
# Get EC2 instance public IP
EC2_IP=$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)
echo "EC2 Public IP: $EC2_IP"

# Test application (from EC2 instance)
curl http://localhost:30000

# Or from your local machine
curl http://$EC2_IP:30000
```

**Access via Browser:**
- `http://<EC2_PUBLIC_IP>:30000`

### 8.4 Set Up Port Forwarding (Alternative Access Method)

```bash
# On your local machine, set up SSH tunnel
ssh -i /path/to/your-key.pem -L 3000:localhost:30000 ubuntu@<EC2_IP>

# Then access via: http://localhost:3000
```

---

## Step 9: Add Monitoring with Prometheus

### 9.1 Install Prometheus Stack using Helm

```bash
# Add Prometheus Helm repository
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

# Install Prometheus Stack
helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --create-namespace \
  --set prometheus.service.type=NodePort \
  --set prometheus.service.nodePort=30090 \
  --set grafana.service.type=NodePort \
  --set grafana.service.nodePort=30091

# Wait for pods to be ready (may take 3-5 minutes)
kubectl wait --for=condition=ready pod -l app.kubernetes.io/name=prometheus -n monitoring --timeout=300s

# Check Prometheus pods
kubectl get pods -n monitoring
```

### 9.2 Update Security Group for Prometheus

Add rule for NodePort 30090:

```bash
aws ec2 authorize-security-group-ingress \
  --group-name k8s-deployment-sg \
  --protocol tcp \
  --port 30090 \
  --cidr 0.0.0.0/0
```

### 9.3 Access Prometheus UI

```bash
# Get EC2 public IP
EC2_IP=$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)

# Access Prometheus
echo "Prometheus URL: http://$EC2_IP:30090"
```

Or via SSH tunnel:

```bash
# On local machine
ssh -i /path/to/your-key.pem -L 9090:localhost:30090 ubuntu@<EC2_IP>
# Access via: http://localhost:9090
```

### 9.4 Configure ServiceMonitor for Metrics Scraping

```bash
# Deploy ServiceMonitor
kubectl apply -f k8s/servicemonitor.yaml -n app-demo

# Verify ServiceMonitor
kubectl get servicemonitor -n app-demo

# Check if Prometheus is scraping (in Prometheus UI: Status → Targets)
```

---

## Step 10: Set Up Grafana Dashboard

### 10.1 Get Grafana Admin Password

```bash
# Get admin password
kubectl get secret --namespace monitoring prometheus-grafana -o jsonpath="{.data.admin-password}" | base64 -d
echo

# Default username: admin
```

### 10.2 Access Grafana UI

```bash
# Get EC2 public IP
EC2_IP=$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)

# Access Grafana
echo "Grafana URL: http://$EC2_IP:30091"
echo "Username: admin"
echo "Password: <from command above>"
```

Or via SSH tunnel:

```bash
# On local machine
ssh -i /path/to/your-key.pem -L 3001:localhost:30091 ubuntu@<EC2_IP>
# Access via: http://localhost:3001
```

### 10.3 Configure Prometheus Data Source in Grafana

1. **Login to Grafana**
   - URL: `http://<EC2_IP>:30091` or `http://localhost:3001` (via tunnel)
   - Username: `admin`
   - Password: (from Step 10.1)

2. **Add Prometheus Data Source**
   - Go to **Configuration** → **Data Sources**
   - Click **"Add data source"**
   - Select **"Prometheus"**
   - URL: `http://prometheus-kube-prometheus-prometheus.monitoring.svc:9090`
   - Click **"Save & Test"**

### 10.4 Create Dashboard

1. Go to **Dashboards** → **New** → **New Dashboard**
2. Add a new panel
3. **Query**: `rate(http_requests_total[5m])`
4. **Visualization**: Graph
5. **Panel Title**: HTTP Request Rate
6. Click **"Apply"** and **"Save Dashboard"**

---

## Step 11: Test Failures and Recovery

### 11.1 Test Pod Failure Recovery

```bash
# Get pod name
POD_NAME=$(kubectl get pods -n app-demo -o jsonpath='{.items[0].metadata.name}')

# Delete a pod
kubectl delete pod $POD_NAME -n app-demo

# Watch Kubernetes recreate it
kubectl get pods -n app-demo -w
```

**Expected**: New pod should be created automatically.

### 11.2 Test Health Check Failure

```bash
# Get EC2 public IP
EC2_IP=$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)

# Simulate health failure
curl -X POST http://$EC2_IP:30000/health/fail

# Watch pods - Kubernetes will restart after 3 failed health checks
kubectl get pods -n app-demo -w

# Check pod restarts
kubectl get pods -n app-demo

# Recover
curl -X POST http://$EC2_IP:30000/health/recover
```

### 11.3 Test Readiness Check Failure

```bash
# Simulate readiness failure
curl -X POST http://$EC2_IP:30000/ready/fail

# Pod should be removed from service endpoints
kubectl get endpoints -n app-demo

# Recover
curl -X POST http://$EC2_IP:30000/ready/recover
```

### 11.4 Monitor in Grafana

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

### Terminate EC2 Instance

**Via AWS Console:**
1. Go to EC2 → Instances
2. Select your instance
3. Click **"Instance State"** → **"Terminate Instance"**
4. Confirm termination

**Via AWS CLI:**

```bash
aws ec2 terminate-instances --instance-ids <instance-id>
```

---

## Quick Reference Commands

```bash
# Get EC2 instance public IP
curl -s http://169.254.169.254/latest/meta-data/public-ipv4

# Check pods
kubectl get pods -n app-demo

# View logs
kubectl logs -f <pod-name> -n app-demo

# Describe resource
kubectl describe pod <pod-name> -n app-demo

# Port forward (if needed)
kubectl port-forward svc/my-k8s-app-service -n app-demo 3000:3000

# Check all resources
kubectl get all -n app-demo
```

---

## Troubleshooting

### Pods Not Starting

```bash
# Check pod events
kubectl describe pod <pod-name> -n app-demo

# Check pod logs
kubectl logs <pod-name> -n app-demo

# Check if image can be pulled
kubectl get events -n app-demo --sort-by='.lastTimestamp'
```

### Can't Access Application from Browser

1. Check security group rules
2. Verify service NodePort: `kubectl get svc -n app-demo`
3. Test from EC2: `curl http://localhost:<nodeport>`
4. Check EC2 public IP is correct

### Prometheus Not Scraping Metrics

```bash
# Verify ServiceMonitor
kubectl get servicemonitor -n app-demo
kubectl describe servicemonitor my-k8s-app-metrics -n app-demo

# Check service labels
kubectl get svc -n app-demo --show-labels

# Verify endpoints
kubectl get endpoints -n app-demo
```

---

**End of AWS EC2 Deployment Guide**
