"""Build the self-contained extension. Reuse verified binaries from .cache."""
from pathlib import Path
import hashlib, io, tarfile, urllib.request, zipfile
ROOT=Path(__file__).resolve().parent
CACHE=ROOT/'.cache'
FILES='manifest.json background.js player.js audio.html recovery.html audio.js pcm.js segment.mjs engine.js LICENSE WHISPER-LICENSE.txt ONNX-LICENSE.txt TRANSFORMERS-LICENSE.txt README.md'.split()
MODEL='https://huggingface.co/onnx-community/whisper-small/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732/'
RUNTIME='https://registry.npmjs.org/@huggingface/transformers/-/transformers-3.8.1.tgz'
HASHES={'vendor/ort-wasm-simd-threaded.jsep.mjs': '08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9',
'vendor/ort-wasm-simd-threaded.jsep.wasm': 'c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39',
'vendor/transformers.min.js': 'aa5002b70e789798da263f5f99c62bd3e8fcd0c119258a493c40c180648365fa',
'models/onnx-community/whisper-small/config.json': '457854d452f17661e197d74aee12b8e74fb75ba30ebfaa7426d0d61ea1e08a18',
'models/onnx-community/whisper-small/generation_config.json': 'f538b28220c6a6d6f1af1458d4141cacb4ef4963df3de98a19490440c412ddf0',
'models/onnx-community/whisper-small/onnx/decoder_model_merged_quantized.onnx': 'ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9',
'models/onnx-community/whisper-small/onnx/encoder_model_quantized.onnx': 'a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92',
'models/onnx-community/whisper-small/preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
'models/onnx-community/whisper-small/tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
'models/onnx-community/whisper-small/tokenizer_config.json': '2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce'}
def download(url):
    with urllib.request.urlopen(url,timeout=240) as r:
        return r.read()
def matches(b,digest):
    return hashlib.sha256(b).hexdigest()==digest
def main():
    package=None
    for name,digest in HASHES.items():
        path=CACHE/name
        if path.exists() and matches(path.read_bytes(),digest):
            continue
        print('Fetching',name,flush=True)
        if name.startswith('vendor/'):
            if package is None:
                package=tarfile.open(fileobj=io.BytesIO(download(RUNTIME)),mode='r:gz')
            data=package.extractfile('package/dist/'+path.name).read()
        else:
            data=download(MODEL+name.split('whisper-small/')[1])
        if not matches(data,digest):
            raise ValueError('Digest mismatch for '+name)
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(data)
    with zipfile.ZipFile(ROOT/'Hindi-Overlay-2.0.2.zip','w',zipfile.ZIP_DEFLATED,compresslevel=2) as out:
        for name in FILES: out.write(ROOT/name,name)
        for name in HASHES: out.write(CACHE/name,name)
if __name__=='__main__':
    main()
