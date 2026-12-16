#!/bin/bash
# proxmox1: zfs-ha biltegia LVM-thin bolumen baten gainean sortu
# (PROXMOX2-n zfs-ha RAID 5-aren gainean sortu zen, web interfazetik)
lvcreate -V 500G -T pve/data -n zfsha
zpool create -o ashift=12 zfs-ha /dev/pve/zfsha
zfs set compression=on zfs-ha
pvesm add zfspool zfs-ha --pool zfs-ha --content images,rootdir --sparse 1

# ARC cachea 2 GB-ra mugatu (bi nodoetan)
echo "options zfs zfs_arc_max=2147483648" > /etc/modprobe.d/zfs.conf
update-initramfs -u -k all
