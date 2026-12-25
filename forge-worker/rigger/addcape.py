# addcape (v2.73, FORGE_ADD_CAPE=sheriff | keeper | guard | captain: only those four, npc sher_..): a cape of his own on a finished rig, the way a weapon is
# added (Miguel, Dec 25: "isnt easier to add the cape after the fact like a weapon is added?"). Black with a red and gold edge, from
# under his collar to his knees, after his own back picture. It hangs on bones of its own under Spine2 (cape_<column>_<row>), and its
# movement is written into every move: each piece hangs down, pushed back by whatever of his back, coat and legs is in its way, and
# trails when he walks and runs. (Not cloth_flap_..: the springs in the game would let his legs through a cape this close.)
# usage: python3 addcape.py rig.glb      (in place)
import io, json, math, os, sys
import numpy as np
from headcloth import Glb, local
from standtall import Clips, qmat, qmul, qinv, qrot, arc, P
COLS, SEGS = 7, 5
# of his height: where it starts and ends, half its width up there and down there; its colours
STYLES = {'sheriff': dict(size=(.672, .288, .104, .170), slope=.036, under=True, cloth=(36, 32, 36), edge=(158, 26, 34), gold=(222, 158, 52), bands=(.0135, .0085, .0115), leaves=False),
          'keeper': dict(size=(.636, .185, .128, .192), slope=.040, under=False, cloth=(92, 22, 88), edge=(224, 160, 44), gold=(150, 92, 20), bands=(.0135, .0030, .0042), leaves=True),
          'guard': dict(size=(.640, .345, .098, .150), slope=.034, under=True, cloth=(36, 32, 36), edge=(158, 26, 34), gold=(110, 16, 24), bands=(.0110, .0040, .0052), leaves=False),
          'captain': dict(size=(.580, .240, .091, .166), slope=0, under=True, hood=((0, .036, .060, .080, .096, .110), (.487, .497, .520, .541, .564, .582)), cloth=(26, 62, 32), edge=(208, 146, 44), gold=(138, 88, 22), bands=(.0105, .0030, .0042), leaves=False)}
STYLE = STYLES.get(os.environ.get('FORGE_ADD_CAPE', ''), STYLES['sheriff']); TOP, HEM, WT, WH = STYLE['size']
OFF = .010                                        # how far it stays off him
TRAIL = {'walk': (.10, .085, .07), 'run': (.30, .13, .10)}   # how far it leans back, how strongly it ripples, how far it swings to the side (standing: the first below)


def smooth(x, sd, loop):
    r = int(3 * sd) + 1; k = np.exp(-.5 * (np.arange(-r, r + 1) / sd) ** 2); k /= k.sum(); n = len(x)
    if n < 3: return x
    ix = np.arange(-r, n + r); ix = np.mod(ix, n - 1) if loop else np.clip(ix, 0, n - 1); y = x[ix]
    m = np.stack([y[r + d:r + d + n] for d in (-3, -2, -1, 0, 1, 2, 3)]).max(0) if n > 7 else y[r:r + n]     # a leg swinging back is made room for a little early
    y = m[ix]; return np.stack([(k[:, None] * y[i:i + 2 * r + 1].reshape(2 * r + 1, -1)).sum(0) for i in range(n)]).reshape(x.shape)


def across(x):                                    # neighbouring columns move together
    y = np.pad(x, ((0, 0), (1, 1)), 'edge'); return np.maximum(x, .25 * y[:, :-2] + .5 * y[:, 1:-1] + .25 * y[:, 2:])


def sew(C, wx, H, hy, weave):                     # the Keeper's gold branches, cut from his own robe in Miguel's picture: one up either side of the middle
    import base64
    from PIL import Image
    K = len(C); I = Image.open(io.BytesIO(base64.b64decode(GOLD))); w = int(.157 * H / wx[int(K * .9), 0] * K); h = int(.180 * H / hy * K); I = I.resize((w, h), Image.LANCZOS); y0 = K - h - int(.020 * H / hy * K)
    for m in (0, 1):
        A = np.asarray(I.transpose(Image.FLIP_LEFT_RIGHT) if m else I).astype(float) / 255; x0 = K // 2 - w - int(.008 * K) if m else K // 2 + int(.008 * K); a = A[..., 1:]; l = A[..., :1] / .55
        R = C[y0:y0 + h, x0:x0 + w]; sh = np.roll(a, (3, 3), (0, 1)); R[:] = (R * (1 - .5 * sh)) * (1 - a) + np.clip(np.array([206, 142, 40]) * (.35 + .65 * l), 0, 255) * a
    return C


GOLD = 'iVBORw0KGgoAAAANSUhEUgAAALMAAADMCAQAAACSaVpsAAAim0lEQVR42u1dO3AbSZZMzq0D80lnwazpkiOzNoJrjFkbgcLFmT3OTawJWWiakDnnUSYbFuFOyCHcCTYi2K6MUahcGqxWubSO5cLDGVX9w4cASGr1IVrG7kj8gMnCq/fJzAccnsNzeA7P4Tk8h+fwHJ7Dc3gOz+E5PIfn8Byew3N4Ds/hAYCr4afhAYUv/FzcfF5cLA44PPz5afuHDHrEHdwBqy8Ls1AEB4KMDnB9QZhJ+bNM6gDXF4QZ3P8PO1yCXw7muEdwACwYv7iJD4HjC51m7i8/ggXxkTk/O4D2BWB2WZljOFg4yOTq5gDbk8OcFzacZoKDgwbx80MO/fRXoD/FAOAB12AYHK7Dp4X5/CwGYOFAABwABweZHqB72tisCAIOFoAztrwMMThchU8Jsy0cAAELC8rKotuBJQfwnhLmzMKBQcBmNnNJCfPhedpMY+zjsYBU4NYcAP5CmYY1Dg4WDDKtz/EB7qeGeVwGCgGRORNyDnMA70lhzsc2JHIWojrHLjuA97QdOmilUXY2GD+Eiy8F82zKtXFwVZFCwFL3+bx3eujePQ5mAMX0VZ5oODAQAEDw+h9H0edLmcXm6vIA6ONgBqDH06PcODA4ODDEPYSOdJxCaeSAujgA/ViYASB/pYFwninUgXFCyoZchNSgdwD10TADWjn4eQpTADAYMuWqphLADk2lJ4F5psuuBmQPEEPfsytza+I4XIWPhxmw3FVhQ/YYb9aEDjgQDZ4GZl3YUAEyJdL6LFMJPj/AujfMp2dXi0+Lq8XF5ai63GziWuSCOmQAAA5l+L4wn5/JJFxtapB9uhkNASCflTVhffVRFTZccYB1+fmP+//5X5kfUFlfAb78byX+B+a66L5gxx0AFgQ/IyTM4dDBLf44OcC6/PwNWweu9RTQwkFwllFiM5f48+zK4jv8lz5MVfYPGrYRFHzXWQMYpEzZKmjYRsiwyMcHUPcOGnTHVAdzAB10AABzzEHA8S266GCOefgl+BDyIX3N49+7/3d9iM/7wHz9sXvc5R7OTvi7Oebo4hYOXQAO8wCzwwe8fjH67RcufqMXH2YHcPdI6Cb9PHMtUkydWbgqVy5pMjEHcljgEKH3uwKBaR83MSdoWAAMBAcLChQZaoIMQPt/O3Q29oVZRjEXABgccuiq40yNsasFQQaQAXcYYe1fbMeXDDac3RgDuABmnexZA0j4j/J/nx8i896T7fBHw09PBhDQRgdSrg8bAlSBD7hDyNgv0wCAedZJKGQUt3AgCHRfargMZn78Ghbzl6K6Igm35o//OgC7N8y3d52/Or91MQ9Zsh9RvYbl1+87ioVMeo7bEK8//OP27gDs3jADtiiB9nmzj8m/4Bp2/Fp1cBsKFYKD5h8OpcnDYAZsMX/veIeXJcotLLogbk33uAsbqkSLlNsDyA+HGbi9u34/f38LHAPzUP29xvVdh3dh0UEH2vzxnziEi7XP0f6fwiI2JAVOkNAABDSsceND0+hJYfaPiDCME4KFgMU00QeQn3YWWE4E9YkNuUWzs3F4nhRmBPJtAPgwzf5yME9f5caf5cM0+wvCDExfuTX+GwdYnxjm8qlj8+hykF0s5AFq7NEIHfRY4uCyyY55hOwJ5UAQWX50AHcnmONoYEJPWcnUmrev7vk64QqMM4bJIe/YJ2gMDBoNUMGvFoPL+8IFMLoRyOHMYXqyM8ynl2hN/zQsYjXaZPJQAPGZ5BoaggPTAyVmx9McNXlxLkAt+boT7eAMIBILDQYgPwxcd4XZZp5nNE2mfMq18ixQC6nitUCLqDSCyNNDdwO7dugI3d86ADpR55jw50f9nniX36KLLr/967Zsd0Zx0sEt7PsPM3qBY5v+8Q97mANij9bRaMGqfoXDNLVjYfyEOzeTV5W8JwMs8uRwgh+YafgwUVLEB4lIrXJLYjUv8zkQBh4B8/RVSav1GYdQxG3muUbxsOTr+1+EfoKZyUXvangxPO89uyow58KwADWBQKlNmKJGORI4oY8+y597UEg86+Oz0dmvJ88IZl3oI3npgXWBdxR4+gonQDz0//I4XsZVTyRW1Wos4oyf8zf952Vb0tdcZ4ESY5xxDeMSFsRq+hG5xUXEUq10VQoF7w41Gj4zDp0u0A9hogBYAR5K7IhxwD2qsD7tiUxXtWbTG4ylMsuL59cILVDUExNXAHEaQsaDU7lBFKd2CeS66hTD59xvLkpvGKEAB2senmXIIVruHC5QewODOnnOMPtsupBD5pO9HcG4GF5dtpO1QY8lttXj87SxH9FLaX+YOcHBGZF6Ovku199p7/ONSEnJrOm4IZJaVVieZWrY/DzzIRXBgiVi57M86sWZ475zTepi4TXdMvLu5rVrvwVaILvnDDOBQBCKYGHNDiSYSKYOtSkVQRqfedMSkA5Ux2X8WKZV+8MclSfa7pRjnCq/Z8JVgYFhcFm6cTRB9mfZNpyjnzHMjNepV55tt4xvexQE9y8lL/1pboYMCtef+wEt2PaFOWIKQcFtU2xN5URClR6lGRyEYnArZ5masP9AxcneMMfDEh5r8h3aO96gh6r6rjzRrFGMUHWWXUMB/mMNbfeEWSSlI4HdobUTR9TUWzVEbrR0vuuzHD42+7G0WD/td5ZFyBlsukvt5yLXyE+a8dm1BW9gEI2A8eP5GPxtnw+WaXmW8x37wW23ZxdouiXErpUv2/B3DtbQMC5gprNnCPNgyIKG1e65Nskt0WYofJ0yeDCwCmQCg+TEAcIIOn1z8sxgFmk4a+nu/WXXgtctdTBKwEUDYmrwQggyucCPMEnZGebBWViaZPKdf+zS9YiAlfNcX4QCrBLdt8MJYCGSEd6dPJsr0Dd6LKZ9AJBnoxs53L1AZ6GMbnKYyp0TonVJ2galDKEP8mxO8+jSnziboojPRCLgIFKZvj3atQ/iQCsFiYMLiVz7DDfDzY/hBLYjzEJ5qhf4aCHggkh+uYd2PkTkirfj5UxjOSp7Lw4W9N+oMozm59ASX+QZwHx6SUH6LhRDDpsxJWDxjrfbnR4emU7TZjSllf/nqrPKAuS28S+oihX7yCHYdwazUOVkgzDN8j4geyxzWd3TGPRktXqGECeMT5K6gHFLoaCektTOBfVnU3Cg8b8M90P0NnaAeXRW2u6g4srls7boQaT1xebAINQgnSRuLeXcBWaeX4hQUwf8RUmVr5L/lUySZ5I3+z4GAOiNhETitVcdBSqYHE7HzoA3q8Gy5GYBxNI/iVUSTls1kLwbKYpnAXPcK9s8OtsE8qBXhgNqpGwysYXNHG/H5vosI6RzVP29WzJ1tdl0/EyKbd8xdnBwybZFpM2swoFBptOsmZHUwcGFPVflFeiWhq8B5P6z6dCV659tcn9PrpmQuSpGS8Ua+QUa2QVBQGRkbChImlkzAdDJtP9sOnSyV9759w2krGGNcOAamS+reBeorOJ9m0iAwallgMNgNs1PnlUjlKnQTcvuu4rymVhq1NcXnm01gxCyCx847FKocMZmLtOzZ6dypbAFYtv402ZSlae5bTZsqxzCg8y8yjDE5LoXZ6GVnj1TzXY5/N82w5729Upx7dY0RX2hTiFw1Jeig0307NlK46tzWGwjHbpGmbFa89XzvrIb0u5i2OzHlgj9bae2vNkG8iCtC4vluV8dGESI1dTIj90POft7WIduy1lmQ2r0J2jNr8oCkCDkcBVPrrnGgxkYBxQum2YonuVppu0WO9xWTR/X6Cy71uUnMq10mGS7RrM/BBruAE5KYsJ18QxXGGy32HHG8ZpqWA9VqZEtS+Mi26BxNUdSzauTITb66JldgeWlJqLt215do29MS6NVCTa23OcYEhIy5NS68tOt/wicXj43mE04z+n9mwS9MtC1KsC66BZgqU5zAAJx4GTURXaz1c+Cjuq5wTwuOZzb8uZaetzOMiwYJFySw0FCBBsU3Rqsls1RtiHj/uFhrpeZiy3X4OSVWyqry8juMwwbKkDvNYOlNpMHuRxL2ecniiiFwmJrvJxwbWiF1iUgkEMHkG1jil0ndL4l6irT+B/Pwmf7nR6NjG/Y5+l2a53BgjVm14CAhMW0Kq+pJa1oMkPLM0xwePfITOM8YkOX/Tr7noyF77rHXe5AYMfzv7a6M991VQcIzuUEiTn+xLWZv3TooIsOumD4BQzdAPEt5rhtROpbpPxx9sTnPfkXjum3wfHk/XfleDtYsLITYeSY8O4erma8EAAIGkAMgSmmGSBUmSk3R6qrXA6b5Y9u5n9e2JIslv29/x0V2xM+Co50xF0qIGE3VmouReJ7FhLCaJ6DIslFVRm2o3PTlMqNn8Kc+PTM900cNKS6Gv5z/B35N4tImnKOIsEwuSdOjxYMGoQBHCYAZMX4REuf7b3AtAJQPF15fbHwSWRYeWN+fvUdkbt0ASUyVjnSuS1TQQcJYOrrv5DCuTXVJYPeQScrI8J0p19EHFFT8gbLL3rfwlX40x6Ln5Wt25z3tPldZiHBkAduka4qvuVfhwVBbJWlnQ9HlwNzsdjFYcNF7XXU9hvhk/60z4ZtvyqXIO51B/DUAAtdOSW1z7lrCSK2GfhcnMnUExRkOtqau1Nilxuxybdg4X20r6M+u2Scwd6T244WMnBGnXEFIgI4rainSpek+zOL8zOZlOvEGAg63Uwp/zxElCcu0BNYzW9Sb2bflcQH0AUSlgEE0VsfU+PLkpjbpgGIiIakwBvN08Im9+fhceQNMVHprVgSjzdFaatIMegVWT0pfG8wA3rm8+L1L170pMIakAFd4AQnACIGi90mJCx8LREqSAcCM+vfgXHkVHOZQqOrwr9jN3K2NjrHWeArbya0FLbYdQxFUUnRdbCpW5EMtXqERc2bpjWmx98pzM6si8p+HvhkrKGKZ+r14a5lNbi+N25bnklNC++Ls6vhNxg0RmdCATZ7e7KqJLFrUrrBjb/6no6aVSsHUVBdrJtNui3GXUunVbNLB704IwCf1NcpvzfbZN/ECeOMy+R8sdZ/fAnm+EzypwW5NDcOUBubWTjobFM/xRtrLpdBDhZxb5D5tZFOfZ0TveE0j4aC24pdMbp596r9FrRLa0Tjy1gR8gbRXPYYDycwqmJkUYqFXbFLVTcd09D7d1A0HW/LF2zWVGs1h2UyBXTpDJmeZm+LbwTmStFqiAOCy2EJXzxcrQLjmwEHcuSJzkTEFIsEZxHxVcei+lIa+PNZ3L+DwiYsC866W98jeSFC96Q98CUuqsvRwYEpjL8RmAMB1tgxDYkzsLR8aczTytOmL0HMLTSsYUM5ZFxUQkq38iau1a0EcMEF4tQZm9nxpFjPNWWZUAQG2bvP+mFwhmKS5QmlBLfkccAqjXiI89G3EjSicP1wlrLAU64SOS8onjVPvvYZABdV382taRStP9sExgUXiYRN9ZrSY9I/XdDGPL0U1MXKQWKaaciV78WWfceKbwXmwlWb00rDEV/1eeV2U6k3OAs8jEa7vgWrcQVMpd6OAHCKvM+oazgpEkQiEmn0eDmM6IRSAtsYNuJIKg2AYaDy0ARtio1YNXV0G1PRrxQ0dCqT0vsi90o9jlmp3C4js4jkpb/oQnldniHjgC2EcNGDIk6R73fokuzF41SmOnvXb16ELBVgqO+H5feerboeEvlSCcNaWTTB4e3sm4F5ekKcKfIJVF9EuPTKbfLtnsLL4wfKe97m9Rk2LkPhsu1tej0rg4AY0pC4n3doMDBIJRba5P3yq+iEpQQ23HB1cddyZdSVNosq95lSKse+ylm+t0MneixxgXcsh8iA2BAscpXPgMHlwFv++UCRAc7sBvCm70YJRaW+0BMK8mzSrxNGi+na0ZjsxZmt1FtluPChSEMGTnV5+ebJ1xDB7dEIHS0YyP/o0ellzOs5iktd5qpBk4goeqghlDhjinhNo7GY+kw8GhnR2FCx/MpoRadVgi0bDFQHB6Q0fld8szDLYZwSNN4did4gldxWoyfb1L5G8aXgBHf/orAt55olfubBIABMzeSV//7YQMqNL4Wq2/ltiphsDBY8M5XGP4+/WZh9W2iaEgaJJ2mF6Uf1g8uezMprxpl3jxp1iiFTpBDOtMZU5bP4UiqNybpXXO2Co9a1V8vjSlqwAAEm778pvsk927L3y28d/Inu8clxBx9wDcDh1kz/cVu7EBgJhznmyLM//vG4l3X78fo93RHm/BqE12C/0fEf/e7/iJfzF2u2BN3JY8k7mMNhjg78cnX4letwmIcg5Alk85e/jv/d+8CPdj/LGg5xoB3SyoApPosTb0ay4cQ96InPkFAVPHRfGsI6R5rThfS68pBn+JJEV8ZrrCGRA94cfZP9Ztnz84sYwLQkm6j2FI+FcZKFfuy0IpK9siCenjjlUm2msIi5NDojDM7W6Wxt8ACTYczbZDhRZSlhvxKpd6egMTAEi1/QxQfcgmBxzfXH9sf88nsHc8xxrT58fMwLGpwN3nd/kwk71u8BwBbXs65xH28B/gs6fA55PL+7XvoeZOi3OeYAuujiFrfogjBHB9fo4L9BuIbFHEAH8yx//w3CPIhEYtHFa2hc+yTr6HYltnXvOmoOqx7n7RkP//W7hTadl11Of12HuG8L+7H7f+7OHb/2v1J1+962XoEt6LjL5wBcAHqO15jD4hav8RoW11UX5e2rb9O2xHgKbRkUpkfre8NP0V70BQ8ym6Fot+/zmSx04VIGB4GRcUupnUtgPKHLBp6IN8Eq1Yh1h+SbnAWOhgQXRMAAYL/onHgy1hmBgDWGJXkBY1MLhxyEkWk3NPNCp2XrU4e0kgBDLR8lm34dI5Std+75wjd18uBD99AR1KhHnEKL1RXunvlJPNxsIyV7lDLuMwdnfu23Z+SjG+K1CpyBMDGSi4YK4GvtmD3aZifFEp/uTwE4M331kIVILGlKhGpjSpvq8d6+XFF8ybjPg2He9VufH5UE4dK5Y2oEF6Fe/ZpuM0f7nOWc79sSPx3KIfE2bbzZ0se9dK2Nl/INlUBjwpvvChGJhoWKwBQCHuava+nz0/1x2ZeuPg+12X4gj3qfbuLU8Rx51byhalRQii9Fcr6Ie5tfwTpWxuSVzQgOUzgMTBw1uU2TI525Riu0fAfdB/Jd76ue5vosO7j9arvoIhXKhmuTNhpIlJOTdiO/+v6XTFnoqh3arg9Z4oLgfqoms2VCJXEKTroSGvlGSuR5FF/agmXIXhRfBeZBJIxP5HIQ9B6XXxwNTN3lpRUJREkhr1vuDOu6yRcLC40Y07VXVw00wzR5N17mrgrDgppL38Nf/bRw0EZkrED2c/EVggZLUU0Cd7d5B2RvYAh51Slra1preYQOFiZBQIzYLM+cQy8bIlk/4dEphR5LnC6TzHUxOSqbo3ojh/rixgWPUqdo+FVis29EBlDS3RnQg4yQV/A1XTOw4gPqWz0+K2c4NWsILlybTSVFfqITr9paBzRgk/ATpJtsColrWBDXsJHjV9G/vQoc9FAJzwC7c1IfX7IwpNWVoDIopbJyVEscihQLM2cNAZ/bsja/CTphKYxNNxfw+dj7k2o4xCnQDh35mKXCf7/ZetKPf2UEQBcsYtGXskzZ2NOI0w4nEK4xx3W2q5QsHv7rNwuH17gNPek55rjNrpP8xM5uC//HfrTvr/+385c7ppdd3MKhC4LFHK9f4sV1BYm9Y3/R3f37IuzH+R1ThFvMIRXdtRtX7AUddwH14X/Xfe6/0jk66Ly0d+zo2nT7rz+++/jvDhrK1ZdXus/KjqYDDABjk2l/HZUgn01faWUrtzp/tmUioyZrebK1FaXHubLBIH45dLixWyHELBMZCcShUFjjon9zbI6j5gLbXa3LBr1yGUHN2bDJfZ5c+Uzz0haQlfSVy/0VBJq7GuizZqcjcKLP1pMbCTq1GYHAhrZwannB+qfh594XhLmUebkdfLuWbVupXkdnbLKtMaoLGwzlS+M0weXep0oXkyOb+elJnDQVV179JZKNyxW4Tm3mIDiitsHE1VBmlLr07my/13I3XP2MTUFDNbKDna8FUq7h0QzYcX2SL3oXZ1eXVzfnl8sZQT7zOzRd5cjIHmT0MO3rFNDIIdX5ovT/yMfWODBsqjSFIm4TmzoI3v5J2dDCIi8mxT4n+qrn1FRdDRfRLqc5aiRz2a7rnKm1FbBmq51Gny5ZRgkUcaHi9HzRPq/52GaothLjwSY8PsGzyMEwMvKszFccsFbmSZEDQQwJbqxTAlSduV9EjltY87b/drwPxccVLsqLd5jgbvgpuot2t5TaNWhE7ZVeVMvOjFO+SNGBwBUb2WsL6l2DGkuQD7yM9FgrZ4AcwCCJL0PkTgGGONogFuVsOIUdW8NwrpopQCn9+HUPmC2oECYfvymmoKGL/Kn+abtv184Pb39WaaxGCm1GJjQYZNYOHDDNsPHwikzPvO+SBhArD/T0RBuCvFwvo3AQyWgI6MQZipoESGdo7zz6beEgVNwDppmt+H0/PRnIK60hVoIVYcms0id97d5b6f1FrSv4QU8xfaVTn+vEKr4BAN23EHy0XMxnZWiUCVOusBk1ycfGr27H3hozxmUSshzlz/NP241Yd36Ma5nqADH38dG19vZUYoX2ic2aS2j2kkxGMloOMvnJ5EhnGsCAjxZAXuSJrxNbl+bM+41p4yAVoBvGmc6gwIPYo7qA8efZAZFTbtvINSw54ruJcW3hWutEHRgGCXEo1zKzLBO3NpT5jG0sI9bl9SxiihR42SsZVEIOl7lxXgDTvui5TECCFrmajikaqYuoHWfdmKUAiryII6Fy41B9REFAM/eIrhTBmX9uxeLtWA6ZKX8Wx+/taazKF7dLbGQdW6te8kDZNaII2uLIce+u44QptsZhxgcqwcFdIuGMzaZjcJtKJcAyyiYJYTBsc/7fjc9TAMYWeiiHeqwRBwHQm+IcDlSd588RKavI3BXTdJvUfppI/m4GOIADNkLxt+0/LO2h42t29WjJ/9ahnR2vBh3wbctBZObpWvka+VA5+ArkLi64TCxspjOnBAaKmVyR+tz7uU1M4Ew5Q7CZSITSWZ2PkGm9zkA0llGcoLif6vhu9m5WhT5+T9BwRb0wZvc4aRNm6kZ+e/tU/d8i9P32vWJPL6VqetMEdUABwKBABO5AkeNtuJlysMghEINlecrUVfHPoqX1HgNxZDObCKVTG131fGBwY1IWqLt2EYwb54qieLjjTs7IecrFbNNpNlDVvb/zrZ8XzAheTkNsa+FMef35pidAWw1L2jY8g0vGm+MBa5C5NYWDiEg5RZGrXDwoUHkcBOJEI+borxHWFyyNE6Y0RuEuelOcG8ZLkB0IrgCc0RGpi51c7vxg2N57mhtFhox2HfPbPjOAhYAM/WbbelN7+z8d6OebumYrQSUapYxPKydza1x/U2WmC4wx9nAjAncRcSp15n7OrT6d/f1knW+vVlJNxy4q/ZHezFC5JZQ5NGX52A3Fzr5LBGc2w2xQObI40M660LxAKhL4AqSyoyxngn6daO7hMCtA8UaW0jrpVylTJcj6HnO2FbgByB6U46RKvRcDwSWfsAp0XiAZZWKYZ3KND7stWMS4zVwxLXYj1YhhCLvFxrzZ99Uqf4rhXn2F1BcgfhooIREHz2Ygr0DOX21cl7AkVj4/Y0HvR8jT6dF+IqJ8Nj2Z9q3Sia188CyQXJ2t/dhUcMuhTleaRW98uqrKk3q3FRPBvXJrWtyT0FnDeDXF47uHDSA/cYVIyzyDWpHZrSGg1/uCqNZWZ80ErrSnypOH7pPIZ5hhLHuUMOXp5iK5wj9XTuXkhEEoG0ms1gr5WKZMufQULnNRzu/wYnx/vxJg8Idic96c+LrMa0ZZiv5eDZwsvvQ7U1b+zdj+OloNJayRj9QnVqSlOFPvtbRDRkyRosgnVA42deN8hpmI2JASAiCST8XfV77i25NzIGHFoLc8t3k7vkgZciVASiM3IrrP4+5TzwEg4y/6o/spVDVtNd+buSwiSksVawgGmdu4QKz2+2pzQi4WQA62nw9udK5ESkuZtYX1NWIGMEUJQWYsW6eqOr+RXJtfX61Oh+LMBrlyjhiU/vNkc3N/mhKkedFHcW+xbcfe7iFcX2n+au/avl9lnMU2jYloBJYa5LhXztZ35yWPosEQiW0J9EOFGGpELxh1mBiBT72/r4aHvjACcbTMWZ3MKJVJuYTBYnO+8TmyQweG0tfpP+6bGb/+vYMOGIBbdF92GjPnPZ9tuqXoX+9ZNabVqlZnvR6yY4sO5vijv+tw4ffL2/4f0Lht/O0cc9xiDmAOQhcMXU68c3wdXWOE0yhtAXp9R3fyeP7iz5Wf98Osc/yae/lHB90Xf4zXB4zO738eA7/gw/jPj1v7zTap5TKAWOtPGEejs8c6VAyGovJfdGZ5wOvtU3aXVVg+qdwTqOXmWI4VdLieBWLOkjybqk/Dz1G716GzeO3Xn/Snaen3ZNdOLT/1SOXKr9F5M96JeDtYUCUrYNBrRJWjhUT+KP9w2Yuzsk4DJrwZYOIzmei96OufFtOG2YM1LkMW+mwRcfi7IhhNlEw+C0BkwiDTVSEeR6cK5uf1NJqezCiEolw1eSTnPcmhcmVBkMizt/2dtCc2EamDDUBLjps20LJHvkV/M32wcEZmtfGwN0J7ROc7qpdDrqzGK6okLRIRS3w7QYdTr5VVIhHZnbHZ3wsU0wLZJj2BnukjOWQpQWCQxSkKFqEg34JSmiM4Ibzt7yyKGCyo2o1GYMhbJ3q0oFBZ5fxh+7BHN5JTqA3dCtVbDuNUA8AGUfy6LMFyBwYLvaVaFBGlpKi1DocgwAwKa3Smi0mxfaDAOEUA4zDgLip7jATCpJGbHW2XxIsUlYCRgSFvQDpaODjDOB4YNkY3MUcZMIxe7VREp0Ef1f76FzcO0/66X+zgTCQaDHpHnYnosTTMLBs0SgYyKFz68y6XfsTAFIu8d0LwB1siC+8ATnzjTcpY5SVrqy8ie1BMgT9kc6WM4ktRg5ytpyQOFt6IpC1quFq4DbYPIoqNA8HufP4BEbFgE0sNuwgGllKBMJZd4j5HsadZ+LZUxFQt/SAQdDo5ecAKg1KZVL+9cqMDo0j0dLE/k3IwlCnDNpABeRYn3smoWSCdL7DR3FgORcoATPcMY7JHqunJG+jBhkAFQFGYDXJvxo0CUdWH4WWWHryhlkDeEWbRExlVDXpWTfx0ph+0tTIeilRW+hMApslPWu/Vz6rNK3Ekwlzj7YZXL89EggdaTYgeKeLedboWItHSQjNqpZu6GhYTXMPycG8HAnkmknq9czkc9Ww5ndps50I8ipUYCs5Cp8wC62Ny83tfxspWvH4EI3kHPHoNzb3XY0QKnKLNsyNqdchLDvf6xHN3d5hKIVgDXZNaHXRqs+m9wSOOaCgSUf5yKqOn7f3jwaIUB7PGMHef6PsIuBWp8mxv3nXrSfKb76ej3d9McWbhjOC16q6mcZVjVGtc4Yxt2KXGEUWkGCdFDf1UWVvuuk7GX8OuIapwT+jasSvkpY9eKG+ikjazfTf40e5ih4GymCQsCl50IZtGYysrlnasUevSRFXyVoZme+QnoscSCnnp5jcnvtvVXyj9VwQspiqfyTOWUANIhtohcVnDiqWptqtmfe6Ba5FkLy++v6W6R7vy8GWGyoOulDc2lVG0sli0ea7bOwRdtm15AZ7XytyLnoMuJgUrLagL30nWr3z1VO+4XN7gum53vAOMy/IxnhXEW07z6VCmqMaU/q2+1LmIhPLGk5uJWdQA2I31swN4C8yDXpy5Rk7oyVrrM1UR0bD0sUWbI+rdbrPnCu9WmM9vfJVuMwemfKG93fqs3viqgWcObfP5f5+IS1UNT2sbAAAAAElFTkSuQmCC'


def main(path):
    r = Clips(path); g, j, nodes = r.g, r.j, r.nodes; sk = j['skins'][0]; joints = sk['joints']; prims = [p for m in j['meshes'] for p in m['primitives'] if 'JOINTS_0' in p['attributes']]
    if any(str(n.get('name', '')).startswith('cape_') for n in nodes): print('addcape: has one'); return
    names = [nodes[i].get('name', '') for i in joints]; ibm = g.view(sk['inverseBindMatrices'])[0].reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); spine = r.idx[P + 'Spine2']
    V = np.concatenate([g.view(p['attributes']['POSITION'])[0].astype(float) for p in prims]); J = np.concatenate([g.view(p['attributes']['JOINTS_0'])[0].astype(int) for p in prims]); W = np.concatenate([g.view(p['attributes']['WEIGHTS_0'])[0].astype(float) for p in prims])
    lo = V[:, 1].min(); H = np.ptp(V[:, 1]); armj = np.array(['Arm' in n or 'Hand' in n or ('Shoulder' in n and not STYLE['leaves'] and 'hood' not in STYLE) for n in names]); arm = (W * armj[J]).sum(1); mx = float(np.median(V[(abs(V[:, 1] - lo - .5 * H) < .02 * H) & (arm < .2), 0]))
    edge = (lambda x: lo + np.interp(np.abs(x - mx) / H, *STYLE['hood']) * H) if 'hood' in STYLE else None      # the lower edge of a hood hanging down his back, from its middle out (Miguel drew the line): the cape comes out from under it
    head = np.array([n[len(P):].startswith('Head') for n in names]); keep = np.where((arm < .35) & ((W * head[J]).sum(1) < .4) & (V[:, 1] < (lo + (TOP + .01) * H if edge is None else edge(V[:, 0]) - .002 * H)) & (V[:, 1] > lo + .03 * H))[0]; keep = np.random.default_rng(1).choice(keep, min(9000, len(keep)), False)
    arm_ = (W * np.array(['Arm' in n or 'Hand' in n for n in names])[J]).sum(1); lv = np.linspace(-1, 1, COLS); ry = lo + (TOP - STYLE['slope'] * lv ** 2) * H if edge is None else edge(mx + lv * WT * H) + (.012 - .010 * lv ** 4) * H; seg = (ry - lo - HEM * H) / SEGS; wide = lambda s: (WT + (WH - WT) * (s / SEGS)) * H

    def hang(X, root, n, base, loop, wave=0, swing=0):
        """X (n, m, 3) the body, in a frame that looks along +z; root (n, COLS, 3): where every piece hangs, row by row"""
        p = root.copy(); out = [p]; th = []
        for s in range(SEGS):
            dx = np.abs(np.gradient(root[0, :, 0])).mean() * (1 + s * .15) * .8; t = np.zeros((n, COLS))
            for c in range(COLS):
                xc = p[:, c, 0] + lv[c] * (wide(s + .5) - wide(s)); down = p[:, c, 1][:, None] - X[:, :, 1]; back = p[:, c, 2][:, None] - X[:, :, 2]; a = np.arctan2(back + OFF * (.45, .8, 1, 1, 1)[s] * H, down)
                a[(np.abs(X[:, :, 0] - xc[:, None]) > dx) | (down < .022 * H) | (down > seg[c] * 1.25)] = 0; t[:, c] = np.clip(a, 0, 1.25).max(1)
            t = np.maximum(across(across(smooth(t, 1.6, loop))), base[:, :, s]) + (wave[:, :, s] if s and not np.isscalar(wave) else 0); th.append(t); q = p.copy(); side = lv * (wide(s + 1) - wide(s)); run = np.sqrt(np.maximum(seg ** 2 - side ** 2, 0))
            q[:, :, 0] += side + (swing[:, :, s] * seg if not np.isscalar(swing) else 0); q[:, :, 1] -= np.cos(t) * run; q[:, :, 2] -= np.sin(t) * run; p = q; out.append(p)
        return np.stack(out, 2)                   # (n, COLS, SEGS + 1, 3)

    # where it lies: on the shoulders, following their slope from the collar out ("make sure the cape is ont he shoulders"), just behind their top
    xs = mx + lv * wide(0); yt = lo + TOP * H; B = V[(arm_ < .5) & ((W * head[J]).sum(1) < .4)]; zt = []
    for x in xs:
        y_ = yt - STYLE['slope'] * H * ((x - mx) / wide(0)) ** 2; m = (abs(B[:, 0] - x) < .02 * H) & (B[:, 1] < y_ - .002 * H) & (B[:, 1] > y_ - .035 * H); zt.append(B[m, 2].min() if m.sum() else np.nan)
    zt = np.array(zt)
    if edge is not None:
        B = V[(arm_ < .97) & ((W * head[J]).sum(1) < .4)]; B = B[(B[:, 1] < edge(B[:, 0]) - .002 * H) | (B[:, 2] > 0)]
        for c, x in enumerate(xs):
            m = (abs(B[:, 0] - x) < .02 * H) & (B[:, 1] > ry[c] - .05 * H) & (B[:, 2] < 0); zt[c] = B[m, 2].min() if m.sum() else np.nan
    elif STYLE['under']:
        for c in np.where(abs(lv) > .5)[0]:
            m = (abs(B[:, 0] - xs[c]) < .02 * H) & (abs(B[:, 1] - lo - .575 * H) < .02 * H); zt[c] = max(zt[c], B[m, 2].min()) if m.sum() else zt[c]
    ok = ~np.isnan(zt); zt = np.interp(xs, xs[ok], zt[ok]) - OFF * (.35 if edge is None else .8) * H
    R0 = np.stack([xs, ry, zt], 1); rest = hang(B[None], R0[None], 1, np.full((1, COLS, SEGS), .03), False)[0]      # (COLS, SEGS + 1, 3)

    # its bones
    M0 = np.eye(4)
    for k in r.chain(spine): M0 = M0 @ local(nodes[k])
    s0 = np.linalg.norm(M0[:3, 0]); Rr = M0[:3, :3] / s0; ids = []; new = []; bone = []
    for c in range(COLS):
        prev = spine; row = []
        for s in range(SEGS + 1):
            L = np.linalg.inv(M0) @ np.r_[rest[c, 0], 1] if s == 0 else np.r_[Rr.T @ (rest[c, s] - rest[c, s - 1]) / s0, 1]
            nodes.append({'name': f'cape_{c}_' + (str(s) if s < SEGS else 'end'), 'translation': [float(v) for v in L[:3]], 'rotation': [0., 0., 0., 1.]}); ni = len(nodes) - 1; nodes[prev].setdefault('children', []).append(ni); r.par[ni] = prev
            M = np.eye(4); M[:3, :3] = Rr * s0; M[:3, 3] = rest[c, s]; joints.append(ni); new.append(np.linalg.inv(M)); row.append(len(joints) - 1); prev = ni
        ids.append(row); bone.append([joints[k] for k in row])
    if len(joints) > 255: raise SystemExit('addcape: too many joints')
    sk['inverseBindMatrices'] = g.append(np.concatenate([ibm, np.array(new)]).transpose(0, 2, 1).reshape(-1, 16).astype(np.float32), 5126, 'MAT4')

    # the cloth: two sheets and an edge, with soft folds that grow toward the hem
    nu, nv = 30, 36; u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); fs, fc = u * SEGS, v * (COLS - 1); i0 = np.minimum(fs.astype(int), SEGS - 1); c0 = np.minimum(fc.astype(int), COLS - 2); ts, tc = fs - i0, fc - c0
    def cub(a, b, c, d, t): t = t[..., None]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
    at = lambda c, s: rest[np.clip(c, 0, COLS - 1), np.clip(s, 0, SEGS)]
    col = lambda c: cub(at(c, i0 - 1), at(c, i0), at(c, i0 + 1), at(c, i0 + 2), ts); S = cub(col(c0 - 1), col(c0), col(c0 + 1), col(c0 + 2), tc)
    fold = (np.cos(v * 2 * np.pi * 4.5 + .4) * .7 + np.cos(v * 2 * np.pi * 8 + 1.7) * .3 - 1.0) * .0125 * H * np.clip(u * 1.15, 0, 1) ** 1.1; S[..., 2] += fold       # (folds only stand away from him)
    S[..., 1] += .0065 * H * np.sin(v * 2 * np.pi * 2.5 + .6) * u ** 4
    # over the shoulders: the cloth runs on from the top of the back to the middle of the shoulder and ends there in the same edge
    T = .0035 * H; mz = float(r.rest(r.idx[P + 'LeftArm'])[2] + r.rest(r.idx[P + 'RightArm'])[2]) / 2; fwd = np.linspace(0, 1, 6)[1:]; yoke = np.zeros((5, COLS, 3))
    for c in range(COLS):
        z1 = mz + (-.030 if STYLE['under'] else .004) * H; zz = R0[c, 2] + (z1 - R0[c, 2]) * fwd
        for i, z in enumerate(zz):
            y_ = R0[c, 1] + .006 * H * math.sin(fwd[i] * 1.8)
            if not STYLE['under']:
                m = (abs(B[:, 0] - xs[c]) < .02 * H) & (abs(B[:, 2] - z) < .014 * H) & (B[:, 1] < min(R0[c, 1] + .05 * H, yt + .003 * H)); y_ = B[m, 1].max() + OFF * .95 * H if m.sum() else y_
            yoke[i, c] = [xs[c], y_, z]
    yoke[:, :, 1] = np.maximum(yoke[:, :, 1], np.stack([np.convolve(np.pad(q_, 1, 'edge'), [.25, .5, .25], 'valid') for q_ in yoke[:, :, 1]]))
    vc = np.linspace(0, COLS - 1, nv + 1); Y = np.stack([np.stack([np.interp(vc, np.arange(COLS), yoke[i, :, k]) for k in range(3)], 1) for i in range(5)])[::-1]      # front first
    d_ = Y[1] - Y[0]; band0 = Y[0] + d_ / np.linalg.norm(d_, axis=1, keepdims=True) * min(.0145 * H, .8 * float(np.linalg.norm(d_, axis=1).min())); S = np.concatenate([Y[:1], band0[None], band0[None], Y[1:], S]); nf = 7; uu = np.r_[1., .967, 0., 0., 0., 0., 0., np.linspace(0, 1, nu + 1)]
    nr = len(S); q = np.arange(nr * (nv + 1)).reshape(nr, nv + 1); rows = [i for i in range(nr - 1) if i != 1]; a, b, c, d = (np.concatenate([z[i] for i in rows]) for z in (q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1])); F = np.concatenate([np.c_[a, b, c], np.c_[a, c, d]])
    P0 = S.reshape(-1, 3); fn = np.cross(P0[F[:, 1]] - P0[F[:, 0]], P0[F[:, 2]] - P0[F[:, 0]])
    if fn[:, 2].sum() > 0: F = F[:, ::-1]; fn = -fn
    _, same = np.unique(np.round(P0 / H, 6), axis=0, return_inverse=True); same = same.ravel(); acc = np.zeros((same.max() + 1, 3))
    for k in range(3): np.add.at(acc[:, k], same[F].ravel(), np.repeat(fn[:, k], 3))
    N = acc[same]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; uv = np.stack([np.repeat(np.linspace(0, 1, nv + 1)[None], nr, 0), np.repeat(uu[:, None], nv + 1, 1)], -1).reshape(-1, 2)
    n0 = q.size; side_r, side_l = q[:, -1], q[::-1, 0]; rim = np.r_[q[0, :-1], side_r[:-1], q[-1, :0:-1], side_l[:-1]]; e, f = rim, np.roll(rim, -1); PV = [P0 + N * T, P0 - N * T]; PN = [N, -N]; PU = [uv] * 2; w_ = [np.arange(n0)] * 2; FF = [F, F[:, ::-1] + n0]
    en = np.zeros((len(rim), 3)); L_ = len(q[0]) - 1; en[:, 1] = 0; en[:L_] = (0, .3, 1); en[L_:L_ + nr - 1] = (1, 0, 0); en[L_ + nr - 1:2 * L_ + nr - 1] = (0, -1, 0); en[2 * L_ + nr - 1:] = (-1, 0, 0); en /= np.linalg.norm(en, axis=1, keepdims=True); k = np.arange(len(rim)); o1, o2 = 2 * n0, 2 * n0 + len(rim)
    PV += [PV[0][rim], PV[1][rim]]; PN += [en, en]; PU += [PU[0][rim]] * 2; w_ += [rim, rim]; m = np.roll(k, -1)
    E_ = np.concatenate([np.c_[o1 + k, o1 + m, o2 + m], np.c_[o1 + k, o2 + m, o2 + k]]); PV, PN, PU, w_ = (np.concatenate(z) for z in (PV, PN, PU, w_)); fn = np.cross(PV[E_[:, 1]] - PV[E_[:, 0]], PV[E_[:, 2]] - PV[E_[:, 0]]); bad = (fn * PN[E_[:, 0]]).sum(1) < 0; E_[bad] = E_[bad][:, ::-1]; FF = np.concatenate(FF + [E_])
    # held by the four bones round every point (a row's bone turns the piece below it); on the shoulders by his back alone
    x_ = np.r_[np.zeros(nf * (nv + 1)), fs.ravel()][w_]; y_ = np.r_[np.tile(vc, nf), fc.ravel()][w_]; on = np.r_[np.ones(nf * (nv + 1)), np.zeros(fs.size)][w_] > 0; ca = np.minimum(y_.astype(int), COLS - 2); fy = y_ - ca; sa = np.clip(np.floor(x_ - .5), 0, SEGS - 1).astype(int); sb = np.minimum(sa + 1, SEGS - 1); fx = np.where(x_ > .5, np.clip(x_ - .5 - sa, 0, 1), 0); I_ = np.array(ids)
    JJ = np.stack([I_[ca, sa], I_[ca + 1, sa], I_[ca, sb], I_[ca + 1, sb]], 1); WW = np.stack([(1 - fy) * (1 - fx), fy * (1 - fx), (1 - fy) * fx, fy * fx], 1)
    top_ = on | (x_ < 1e-6); JJ[top_] = [joints.index(spine), 0, 0, 0]; WW[top_] = [1, 0, 0, 0]
    # its picture
    from PIL import Image
    K = 1024 if STYLE['leaves'] else 512; yy, xx = np.mgrid[0:K, 0:K] / (K - 1); wx = 2 * (WT + (WH - WT) * yy) * H; hy = (TOP - HEM) * H; dd = np.minimum(np.minimum(xx, 1 - xx) * wx, (1 - yy) * hy) / H; rng = np.random.default_rng(2)
    weave = np.sin(np.arange(K) * 2 * np.pi / 4)[None] * np.sin(np.arange(K) * 2 * np.pi / 4 + np.pi / 2)[:, None] * 2.2 + rng.normal(0, 1.6, (K, K)); C = np.zeros((K, K, 3)) + STYLE['cloth']; e0, g0, g1 = STYLE['bands']; C *= (1 + .20 * np.cos(xx * 2 * np.pi * 4.5 + .4) * np.clip(yy * 1.2, 0, 1))[..., None]; C += weave[..., None]
    band = lambda a, b: (np.clip((dd - a) / .0012 + .5, 0, 1) * np.clip((b - dd) / .0012 + .5, 0, 1))[..., None]
    if STYLE['leaves']: C = sew(C, wx, H, hy, weave)
    C = C * (1 - band(-1, e0)) + (np.array(STYLE['edge']) + weave[..., None]) * band(-1, e0); C = C * (1 - band(g0, g1)) + np.array(STYLE['gold']) * band(g0, g1); b_ = io.BytesIO(); Image.fromarray(np.clip(C, 0, 255).astype(np.uint8)).save(b_, 'JPEG', quality=92)
    while len(g.bin) % 4: g.bin.append(0)
    j['bufferViews'].append({'buffer': 0, 'byteOffset': len(g.bin), 'byteLength': len(b_.getvalue())}); g.bin += b_.getvalue(); j.setdefault('images', []).append({'bufferView': len(j['bufferViews']) - 1, 'mimeType': 'image/jpeg', 'name': 'cape'}); j.setdefault('samplers', []).append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071})
    j.setdefault('textures', []).append({'source': len(j['images']) - 1, 'sampler': len(j['samplers']) - 1}); j['materials'].append({'name': 'Cape', 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(j['textures']) - 1}, 'metallicFactor': 0, 'roughnessFactor': .85}})
    A = {'POSITION': g.append(PV.astype(np.float32), 5126, 'VEC3'), 'NORMAL': g.append(PN.astype(np.float32), 5126, 'VEC3'), 'TEXCOORD_0': g.append(PU.astype(np.float32), 5126, 'VEC2'), 'JOINTS_0': g.append(JJ.astype(np.uint8), 5121, 'VEC4'), 'WEIGHTS_0': g.append(WW.astype(np.float32), 5126, 'VEC4')}
    j['accessors'][A['POSITION']].update(min=[float(v) for v in PV.astype(np.float32).min(0)], max=[float(v) for v in PV.astype(np.float32).max(0)]); mesh = next(m for m in j['meshes'] if any('JOINTS_0' in p['attributes'] for p in m['primitives']))
    mesh['primitives'].append({'attributes': A, 'indices': g.append(FF.astype(np.uint16).reshape(-1, 1), 5123, 'SCALAR'), 'material': len(j['materials']) - 1})

    # and its movement in every move
    Vk = np.c_[V[keep], np.ones(len(keep))]; Jk, Wk = J[keep], W[keep]; sr = np.zeros(4); rep = {}
    tr0 = {}; q0 = r.world({'samplers': [], 'channels': []}, tr0, spine, np.zeros(1))[0][0]
    for an in j['animations']:
        tr = r.tracks(an)
        if (r.hips, 'rotation') not in tr: continue
        tm = r.times(an, tr); n = len(tm); X = np.zeros((n, len(keep), 3))
        for jn in np.unique(Jk):
            q, p, s = r.world(an, tr, joints[jn], tm); M = np.zeros((n, 4, 4)); M[:, :3, :3] = qmat(q) * s; M[:, :3, 3] = p; M[:, 3, 3] = 1; M = (M @ ibm[jn])[:, :3]
            for c in range(4):
                m = np.where((Jk[:, c] == jn) & (Wk[:, c] > 0))[0]
                if len(m): X[:, m] += Wk[m, c][None, :, None] * np.einsum('nij,mj->nmi', M, Vk[m])
        sq, sp, ss = r.world(an, tr, spine, tm); rel = qmul(sq, np.repeat(qinv(q0)[None], n, 0)); up = qrot(rel, np.repeat([[0, 1., 0]], n, 0)); fw = qrot(rel, np.repeat([[0, 0, 1.]], n, 0)); yaw = np.unwrap(np.arctan2(fw[:, 0], fw[:, 2])); Yq = np.stack([np.zeros(n), np.sin(yaw / 2), np.zeros(n), np.cos(yaw / 2)], 1); Yi = qinv(Yq)
        loop = np.abs(np.abs((sq[0] * sq[-1]).sum()) - 1) < .002; root = sp[:, None] + qrot(np.repeat(sq[:, None], COLS, 1), np.repeat((((R0 - M0[:3, 3]) @ Rr) / s0 * ss)[None], n, 0))
        turn = lambda Z: qrot(np.repeat(Yi[:, None], Z.shape[1], 1), Z); lean, ripple, side = TRAIL.get(an['name'], (.035, .045, .025)); long_ = float(tm[-1] - tm[0]); times = max(1, round(long_ / (.62 if an['name'] == 'run' else 1.05 if an['name'] == 'walk' else 2.7))); ph = np.linspace(0, 2 * np.pi * times, n)[:, None, None]
        row = np.arange(SEGS)[None, None]; base = lean * np.linspace(.75, 1.15, SEGS)[None, None] + np.zeros((n, COLS, SEGS))           # a wave runs down the cloth, a little later on one side than on the other; it only ever lifts it away from him
        wave = ripple * (1 + np.sin(ph - row * 1.35 + lv[None, :, None] * 1.5)) * np.linspace(.2, 1.35, SEGS)[None, None]; swing = side * np.sin(ph * (1 if times % 2 or times == 1 else .5) - row * .55 + .8) * np.linspace(.3, 1.2, SEGS)[None, None] + np.zeros((n, COLS, SEGS)); pts = hang(turn(X), turn(root), n, base, loop, wave, swing)
        rigid = np.clip((up[:, 1] - .35) / .35, 0, 1)[:, None]                       # upside down or lying: it stays on his back
        for c in range(COLS):
            pq = sq
            for s in range(SEGS):
                d0 = np.repeat((rest[c, s + 1] - rest[c, s])[None], n, 0); d1 = pts[:, c, s + 1] - pts[:, c, s]; w = qmul(Yq, arc(d0, d1)); w = np.where((w * rel).sum(1, keepdims=True) < 0, -w, w); w = w * rigid + rel * (1 - rigid); w /= np.linalg.norm(w, axis=1, keepdims=True); wq = qmul(w, np.repeat(q0[None], n, 0)); r.put(an, tr, bone[c][s], 'rotation', qmul(qinv(pq), wq)); tr = r.tracks(an); pq = wq
        rep[an['name']] = round(float(np.degrees(np.arctan2(pts[:, :, 0, 2] - pts[:, :, -1, 2], pts[:, :, 0, 1] - pts[:, :, -1, 1])).max()), 0)
    g.save(path); print('addcape', json.dumps({'points': len(PV), 'joints': len(joints), 'most': rep}))


if __name__ == '__main__': main([a for a in sys.argv[1:] if a.endswith('.glb')][0])
