"""Separate the Blackthorn pack from its painted shadows in Flow plate coordinates."""
from PIL import Image, ImageChops, ImageDraw

# Original sprite rect on each archived endpoint. The tall boots and lower
# coils stay planted throughout the take, so the same contours fit both.
PLATES = {
    'enemy_witch': (61, 262, 598, 755),
    'enemy_adder': (230, 61, 820, 598),
}

# Follow the torn hem, both soles and the outer edge of the coils. Keep the
# tail's sweep clear below the coils. It passes over the shadow in the video.
OUTLINES = {
    'enemy_witch': [
        (0, 0), (720, 0), (720, 941), (566, 941), (543, 936), (518, 935),
        (507, 924), (492, 915), (484, 897), (460, 897), (476, 940),
        (465, 951), (439, 946), (435, 938), (434, 897), (404, 897),
        (406, 918), (390, 897), (347, 897), (345, 912), (332, 914),
        (317, 925), (303, 928), (279, 926), (274, 922), (293, 909),
        (302, 897), (268, 897), (249, 914), (222, 919), (168, 913), (0, 913)
    ],
    'enemy_adder': [
        (0, 0), (1280, 0), (1280, 531), (1027, 531), (1021, 548),
        (1012, 562), (1000, 573), (982, 583), (949, 592), (924, 595),
        (875, 596), (875, 720), (615, 720), (615, 585), (575, 574),
        (549, 562), (530, 550), (513, 534), (499, 512), (494, 496), (0, 496)
    ],
}


def matte(key, size):
    mask = Image.new('L', size)
    ImageDraw.Draw(mask).polygon(OUTLINES[key], fill=255)
    return mask


def clean_sprite(key, sprite):
    x, y, w, h = PLATES[key]
    # The resting tail hooks right. Cut the remaining sliver under the coil.
    mask = matte(key, (x + w, y + h))
    if key == 'enemy_adder':
        ImageDraw.Draw(mask).polygon([(615, 585), (673, 594), (723, 595),
                                      (721, 608), (726, 620), (741, 631), (764, 638),
                                      (794, 638), (826, 627), (834, 661), (615, 661)], fill=0)
        ImageDraw.Draw(mask).polygon([(748, 614), (755, 602), (765, 596),
                                      (788, 590), (818, 589), (875, 596),
                                      (875, 614), (806, 614), (772, 623)], fill=0)
    alpha = mask.crop((x, y, x + w, y + h)).resize(sprite.size, Image.Resampling.LANCZOS)
    clean = sprite.copy()
    clean.putalpha(ImageChops.multiply(sprite.getchannel('A'), alpha))
    return clean
