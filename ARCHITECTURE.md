# Jupyter Notebook Architecture

## Overview
Secure access to Jupyter Notebook running on a private EC2 instance using CloudFront and Cognito authentication.

## Architecture Flow

```
User → CloudFront → Lambda@Edge (Auth) → ALB → Private EC2 (Jupyter)
                         ↓
                    Cognito Login
```

## Key Components

### Network Setup
- **VPC**: vpc-0353b287e7c62dc92c
- **Public Subnets**: us-east-1a, us-east-1b (for ALB)
- **Private Subnet**: us-east-1b (for EC2)
- **Bastion Host**: SSH access to private instance

### EC2 Instance
- **ID**: i-02h547b21ce15ee59
- **Type**: trn1.2xlarge
- **Private IP**: 10.0.157.162
- **Jupyter**: Running on port 8888 with virtual env `/opt/aws_neuronx_venv_pytorch_2_8`
- **Security**: Only accepts traffic from ALB on port 8888

### Load Balancer
- **Type**: Application Load Balancer (internet-facing)
- **Target Group**: neuron-training-demo-tg
- **Health Check**: HTTP on port 8888, path `/`, accepts 200-499 codes
- **Listener**: HTTP:80 forwards to target group

### CloudFront
- **Domain**: d2m6cpgd98jemp.cloudfront.net
- **Origin**: ALB
- **Cache**: Disabled (dynamic content)
- **Methods**: All HTTP methods allowed (GET, POST, PUT, PATCH, DELETE)
- **WAF**: Enabled for basic protection

### Authentication (Lambda@Edge)
- **Function**: training-demo (Node.js 20.x)
- **ARN**: arn:aws:lambda:us-east-1:975050117197:function:training-demo:4
- **Trigger**: Viewer request
- **Cookie**: jupyter-auth-token (24hr lifetime)

### Cognito
- **Domain**: us-east-1kesoim3dx.auth.us-east-1.amazoncognito.com
- **Client ID**: 5v0qrud0830r3euogddl6obe6h
- **Callback**: https://d2m6cpgd98jemp.cloudfront.net/oauth2/idpresponse
- **Scopes**: openid, email, profile

## How It Works

**First Visit (No Auth):**
1. User visits CloudFront URL
2. Lambda@Edge checks for auth cookie - not found
3. Redirects to Cognito login
4. User logs in with credentials
5. Cognito redirects back with auth code
6. Lambda@Edge sets cookie and redirects to Jupyter
7. User sees notebook interface

**Subsequent Visits:**
1. Lambda@Edge finds valid cookie
2. Request passes through to ALB → EC2
3. User accesses Jupyter directly

## Common Operations

### Manage Jupyter Service
```bash
sudo systemctl start jupyter    # Start
sudo systemctl stop jupyter     # Stop
sudo systemctl status jupyter   # Check status
tail -f /home/ubuntu/jupyter.log  # View logs
```

### Access Private Instance
```bash
ssh -i reinvent-demo.pem -J ec2-user@<BASTION-IP> ubuntu@10.0.157.162
```

### Update Lambda@Edge
1. Edit code in Lambda console
2. Deploy changes
3. Publish new version
4. Update CloudFront behavior with new ARN
5. Wait ~15 minutes for deployment

### Add Cognito Users
Go to Cognito console → Create user → User gets temp password via email

## Troubleshooting

**Target unhealthy?**
- Check if Jupyter is running: `ps aux | grep jupyter`
- Test from bastion: `curl http://10.0.157.162:8888/`
- Verify security group allows ALB traffic

**Can't login?**
- Clear browser cookies
- Check callback URL matches exactly in Cognito
- Review Lambda@Edge logs in CloudWatch

**403 errors when saving notebooks?**
- Verify all HTTP methods allowed in CloudFront
- Check Lambda@Edge isn't blocking API paths

## Security Notes

- Private instance has no public IP or internet access
- All traffic encrypted via HTTPS through CloudFront
- Authentication handled by Cognito before reaching Jupyter
- WAF provides basic protection against common attacks
- Session cookies are HTTP-only and secure