#!/usr/bin/env python3
"""
The words heard in passing (public/sounds/words/NN.mp3): a sentence said by someone in the courts
or in the Beit HaMoked as the player walks by. Who says which, where and when: src/world/passing.ts.

LINES has each one's text, the voice, the words as they are said (`ipa`, ˈ before the stressed
vowel) and the seed of the chosen take. Flowing speech, as the user chose by ear (2026-12-24):
a little quicker than the narration, the small words unstressed, the sentences run together.
Never the voices of Elazar, Yehudah, the source quotes or the player.

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_passing_words.py [NN ...]

Needs what scripts/build_voice_he.py needs.
"""
import os
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build_voice_he as vh  # noqa: E402

OUT = vh.bv.ROOT / 'public' / 'sounds' / 'words'
SPEED = 1.1
STEPS = 14
CHILD = 'boy'  # maya, a little higher: there is no child's voice

SHH = '18'  # begins with a "shh", which the voice can only say as a word: a breath of noise instead

LINES = {
    '01': ('הגעתם מהגליל? בטח הלכתם כמה ימים!', 'daniel',
           'higˈatem mehagalˈil? bˈetaχ halˈaχtem kamˈa jamˈim!', 4),
    '02': ('עוד מעט יקריבו גם את שלנו. שום קרבן לא קודם לתמיד של שחר.', 'jonathan',
           'ʔod meʔˈat jakʁˈivu gam ʔet ʃelˈanu. ʃum koʁbˈan lo kodˈem latamˈid ʃel ʃˈaχaʁ.', 4),
    '03': ('בדקתי את הכבש שוב ושוב, אין בו שום מום.', 'jonathan',
           'badˈakti ʔet hakˈeves ʃˈuv vaʃˈuv, ʔen bˈo ʃum mˈum.', 4),
    '04': ('את השלמים נאכל היום בירושלים, כל המשפחה יחד.', 'daniel',
           'ʔet haʃlamˈim noχˈal hajˈom biʁuʃalˈajim, kol hamiʃpaχˈa jˈaχad.', 2),
    '05': ('אבא, אלה הדלתות של ניקנור? אלה שניצלו מהים?', 'boy',
           'ʔˈaba, ʔˈele hadlatˈot ʃel nikanˈoʁ? ʔˈele ʃenitslˈu mehajˈam?', 1),
    '06': ('תסתכל על העשן. שום רוח לא מנצחת אותו!', 'david',
           'tistakˈel ʔal heʔaʃˈan. ʃum ʁˈuaχ lo menatsˈaχat ʔotˈo!', 5),
    '07': ('הייתי כאן בשמחת בית השואבה. שמחה כזאת לא ראיתי מימיי!', 'daniel-old',
           'hajˈiti kan besimχˈat bet haʃoʔevˈa. simχˈa kazˈot lo ʁaʔˈiti mijamˈaj!', 4),
    '08': ('את מריחה? זאת הקטורת! כלה בירושלים לא צריכה בושם.', 'noa',
           'ʔat meʁiχˈa? zot haktˈoʁet! kalˈa biʁuʃalˈajim lo tsʁiχˈa bˈosem.', 5),
    '09': ('באיזה שופר שמים את הכסף לקינים?', 'shira',
           'beʔˈejze ʃofˈaʁ samˈim ʔet hakˈesef lakinˈim?', 3),
    '10': ('את השער הגדול שומעים עד יריחו!', 'jonathan',
           'ʔet haʃˈaʔaʁ hagadˈol ʃomʔˈim ʔad jeʁiχˈo!', 1),
    '11': ('איך יקריבו קרבן של אדם, והוא לא עומד לידו? בשביל זה אנחנו כאן.', 'jonathan-old',
           'ʔeχ jakʁˈivu koʁbˈan ʃel ʔadˈam, vehˈu lo ʔomˈed lejadˈo? biʃvˈil ze ʔanˈaχnu kan.', 4),
    '12': ('בעיר שלנו קוראים עכשיו במעשה בראשית.', 'david',
           'baʔˈiʁ ʃelˈanu koʁʔˈim ʔaχʃˈav bemaʔasˈe beʁeʃˈit.', 1),
    '13': ('כשתוקעים, כולנו משתחווים.', 'daniel',
           'kʃetokʔˈim, kulˈanu miʃtaχavˈim.', 5),
    '14': ('עומדים צפופים, ובכל זאת יש לכולם מקום להשתחוות.', 'ethan',
           'ʔomdˈim tsfufˈim, uveχˈol zot jeʃ leχulˈam makˈom lehiʃtaχavˈot.', 2),
    '15': ('כבר טבלתי. אולי היום אזכה בפיס!', 'jonathan',
           'kvaʁ tavˈalti. ʔulˈaj hajˈom ʔezkˈe bapˈajis!', 3),
    '16': ('בוא, תתחמם ליד המדורה.', 'daniel',
           'bˈo, titχamˈem lejˈad hameduʁˈa.', 1),
    '17': ('בקטורת עוד לא זכיתי, ואומרים שהיא מעשירה.', 'ethan',
           'baktˈoʁet ʔod lo zaχˈiti, veʔomʁˈim ʃehi maʔaʃiʁˈa.', 2),
    '18': ('ששש... זקני בית אב ישנים.', 'daniel',
           'ziknˈe bet ʔˈav jeʃenˈim.', 2),
}


def shh(sr: int) -> np.ndarray:
    """A soft "shh": noise between 1.8 and 6 kHz that swells and dies away."""
    n = int(.55 * sr)
    f = np.fft.rfftfreq(n, 1 / sr)
    band = np.exp(-(np.log2(np.maximum(f, 1) / 3200) / .75) ** 2)
    w = np.fft.irfft(np.fft.rfft(np.random.default_rng(1).standard_normal(n)) * band, n)
    t = np.linspace(0, 1, n)
    w *= np.minimum(1, t / .2) * np.minimum(1, (1 - t) / .45)
    return np.concatenate([w * (.045 / np.sqrt((w ** 2).mean())), np.zeros(int(.18 * sr))]).astype(np.float32)


def main() -> None:
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts = load_text_to_speech(str(b / 'onnx'))
    OUT.mkdir(parents=True, exist_ok=True)
    for n in sys.argv[1:] or LINES:
        text, voice, ipa, seed = LINES[n]
        name = 'maya' if voice == CHILD else voice.removesuffix(vh.OLD)
        style = load_voice_style([str(b / 'voices' / f'{name}.json')])
        np.random.seed(seed)
        w, _ = tts(ipa, lang='he', style=style, total_step=STEPS, speed=SPEED, text_is_phonemes=True, silence_duration=.12)
        w = vh.finish(np.asarray(w).reshape(-1), tts.sample_rate)
        if n == SHH:
            w = np.concatenate([shh(tts.sample_rate), w])
        af = vh.AGED if voice.endswith(vh.OLD) else 'rubberband=pitch=1.12:formant=shifted' if voice == CHILD else 'anull'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(tts.sample_rate), '-ac', '1', '-i', '-',
                        '-af', af, '-b:a', '64k', str(OUT / f'{n}.mp3')], input=w.astype('<f4').tobytes(), check=True)
        print(n, text)


if __name__ == '__main__':
    main()
