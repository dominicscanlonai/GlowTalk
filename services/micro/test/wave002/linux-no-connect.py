"""Launch the Linux Micro test child with outbound connect(2) disabled."""
import ctypes
import errno
import os
import sys

seccomp = ctypes.CDLL('libseccomp.so.2')
seccomp.seccomp_init.argtypes = [ctypes.c_uint32]
seccomp.seccomp_init.restype = ctypes.c_void_p
seccomp.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
seccomp.seccomp_rule_add.argtypes = [
    ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint,
]
seccomp.seccomp_load.argtypes = [ctypes.c_void_p]
seccomp.seccomp_release.argtypes = [ctypes.c_void_p]
context = seccomp.seccomp_init(0x7fff0000)  # SCMP_ACT_ALLOW
if not context:
    raise SystemExit('Could not allocate test syscall filter')
try:
    for name in (b'connect', b'io_uring_setup'):
        syscall = seccomp.seccomp_syscall_resolve_name(name)
        if syscall < 0 or seccomp.seccomp_rule_add(context, 0x00050000 | errno.EPERM, syscall, 0):
            raise SystemExit('Could not configure test syscall filter')
    if seccomp.seccomp_load(context):
        raise SystemExit('Could not activate test syscall filter')
finally:
    seccomp.seccomp_release(context)
os.execv(sys.argv[1], sys.argv[1:])
