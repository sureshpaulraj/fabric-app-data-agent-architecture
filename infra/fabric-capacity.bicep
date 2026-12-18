targetScope = 'resourceGroup'

@description('Globally available name for the new Fabric capacity. Use lowercase letters and digits.')
@minLength(3)
@maxLength(63)
param capacityName string

@description('Azure region supporting your required Fabric workloads and with sufficient capacity quota.')
param location string

@description('Paid Fabric capacity SKU. Confirm availability and pricing before deploying.')
@allowed(['F2', 'F4', 'F8', 'F16', 'F32', 'F64', 'F128', 'F256', 'F512', 'F1024', 'F2048'])
param skuName string = 'F2'

@description('User principal name of an administrator in the owning Entra tenant.')
@secure()
@minLength(1)
param capacityAdmin string

resource capacity 'Microsoft.Fabric/capacities@2023-11-01' = {
  name: capacityName
  location: location
  sku: {
    name: skuName
    tier: 'Fabric'
  }
  properties: {
    administration: {
      members: [capacityAdmin]
    }
  }
}

output capacityResourceId string = capacity.id
