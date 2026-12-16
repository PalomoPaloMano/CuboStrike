import zlib
import struct
import os

def create_png(width, height, get_pixel):
    raw_data = bytearray()
    for y in range(height):
        raw_data.append(0) # filter type none
        for x in range(width):
            r, g, b, a = get_pixel(x, y, width, height)
            raw_data.extend([r, g, b, a])
    
    compressed = zlib.compress(bytes(raw_data), 9)
    png = bytearray(b'\x89PNG\r\n\x1a\n')
    
    # IHDR
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    ihdr_crc = zlib.crc32(b'IHDR' + ihdr_data)
    png.extend(struct.pack('>I', 13) + b'IHDR' + ihdr_data + struct.pack('>I', ihdr_crc))
    
    # IDAT
    idat_crc = zlib.crc32(b'IDAT' + compressed)
    png.extend(struct.pack('>I', len(compressed)) + b'IDAT' + compressed + struct.pack('>I', idat_crc))
    
    # IEND
    iend_crc = zlib.crc32(b'IEND')
    png.extend(struct.pack('>I', 0) + b'IEND' + struct.pack('>I', iend_crc))
    
    return bytes(png)

def cubostrike_pixel(x, y, w, h):
    nx = (x / (w - 1)) * 2 - 1
    ny = (y / (h - 1)) * 2 - 1
    dist = (nx**2 + ny**2)**0.5
    
    squircle = (abs(nx)**3.6 + abs(ny)**3.6)**(1/3.6)
    if squircle > 0.94:
        return (0, 0, 0, 0)
    
    bg_r = int(11 + 18 * (1 - min(1.0, dist)))
    bg_g = int(14 + 14 * (1 - min(1.0, dist)))
    bg_b = int(20 + 12 * (1 - min(1.0, dist)))
    
    if squircle > 0.86:
        return (245, 158, 11, 255)
    
    cy = ny + 0.04
    cx = nx
    
    diamond = abs(cx) / 0.52 + abs(cy) / 0.44
    if diamond < 0.95:
        if cy < -0.05 and abs(cx) < 0.48:
            return (251, 191, 36, 255) # Top gold facet
        elif cx < 0:
            return (217, 119, 6, 255)  # Left amber facet
        else:
            return (180, 83, 9, 255)   # Right dark amber facet
            
    is_crosshair = False
    if (abs(nx) < 0.05 and abs(ny) < 0.48 and abs(ny) > 0.12) or \
       (abs(ny) < 0.05 and abs(nx) < 0.48 and abs(nx) > 0.12):
        is_crosshair = True
        
    if is_crosshair:
        return (255, 255, 255, 255)
        
    if abs(nx) < 0.05 and abs(ny) < 0.05:
        return (239, 68, 68, 255) # Red central sniper dot
        
    return (bg_r, bg_g, bg_b, 255)

os.makedirs('public', exist_ok=True)
with open('public/icon-192.png', 'wb') as f:
    f.write(create_png(192, 192, cubostrike_pixel))

with open('public/icon-512.png', 'wb') as f:
    f.write(create_png(512, 512, cubostrike_pixel))

android_densities = [
    ('android/app/src/main/res/mipmap-mdpi', 48),
    ('android/app/src/main/res/mipmap-hdpi', 72),
    ('android/app/src/main/res/mipmap-xhdpi', 96),
    ('android/app/src/main/res/mipmap-xxhdpi', 144),
    ('android/app/src/main/res/mipmap-xxxhdpi', 192),
]

for folder, size in android_densities:
    os.makedirs(folder, exist_ok=True)
    icon_path = os.path.join(folder, 'ic_launcher.png')
    icon_round_path = os.path.join(folder, 'ic_launcher_round.png')
    img_data = create_png(size, size, cubostrike_pixel)
    with open(icon_path, 'wb') as f:
        f.write(img_data)
    with open(icon_round_path, 'wb') as f:
        f.write(img_data)

print("Android mipmap icons generated successfully!")
