using 'fabric-capacity.bicep'

param capacityName = readEnvironmentVariable('FABRIC_CAPACITY_NAME')
param location = readEnvironmentVariable('FABRIC_CAPACITY_REGION')
param capacityAdmin = readEnvironmentVariable('FABRIC_CAPACITY_ADMIN')
param skuName = readEnvironmentVariable('FABRIC_CAPACITY_SKU', 'F2')
