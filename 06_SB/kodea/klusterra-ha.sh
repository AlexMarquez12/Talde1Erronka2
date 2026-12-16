#!/bin/bash
# sisa2-cl klusterra: QDevice, diskoak zfs-ha-ra eta HA

# QDevice-a gehitu (Ubuntu 20.04, corosync-qnetd) eta egoera egiaztatu
pvecm qdevice setup 192.168.71.26
pvecm status

# 104-ren EFI eta TPM diskoak zfs-ha-ra mugitu
qm disk move 104 efidisk0 zfs-ha --delete 1
qm disk move 104 tpmstate0 zfs-ha --delete 1

# ISOak kendu, migrazioa ez eragozteko
for id in 100 101 104; do qm set $id --ide2 none,media=cdrom; done

# HA taldea (proxmox1-ek lehentasuna) eta baliabideak
ha-manager groupadd osasunlab-ha --nodes "proxmox1:2,PROXMOX2:1"
ha-manager add vm:100 --group osasunlab-ha --max_restart 1 --max_relocate 1 --state started
ha-manager add vm:101 --group osasunlab-ha --max_restart 1 --max_relocate 1 --state started
ha-manager status
