#!/usr/bin/env python3
"""Static-only audit; requires packages tree-sitter, tree-sitter-swift, openstep-parser. Not a substitute for Xcode or iPhone testing."""
from pathlib import Path
import json,math,re,xml.etree.ElementTree as ET,tree_sitter,tree_sitter_swift
from openstep_parser import OpenStepDecoder
root=Path(__file__).resolve().parents[1]
with (root/'MyDietNative.xcodeproj/project.pbxproj').open() as f: proj=OpenStepDecoder.ParseFromFile(f)
o=proj['objects']; assert proj['rootObject'] in o
for v in o.values():
 for k in ['fileRef','productReference','buildConfigurationList','mainGroup','productRefGroup','target','targetProxy','containerPortal']:
  if k in v: assert v[k] in o,(k,v[k])
 for k in ['children','files','targets','buildPhases','buildConfigurations','dependencies']:
  if k in v: assert all(x in o for x in v[k]),(k,v[k])
names={v.get('path') for v in o.values() if v['isa']=='PBXFileReference'}
assert all(p.name in names for p in (root/'MyDietNative').glob('*.swift'))
assert all(p.name in names for p in (root/'MyDietNative/Resources').glob('*.json'))
scheme=ET.parse(root/'MyDietNative.xcodeproj/xcshareddata/xcschemes/myDiet.xcscheme');assert all(x.attrib['BlueprintIdentifier'] in o for x in scheme.iter('BuildableReference'))
assert 'MealLoggingUITests.swift' in names
test_ref = scheme.find('.//TestableReference/BuildableReference')
assert o[test_ref.attrib['BlueprintIdentifier']]['productType'] == 'com.apple.product-type.bundle.ui-testing'
print('PASS: Xcode project references, shared scheme, native Swift source files and catalog resources.')
parser=tree_sitter.Parser(tree_sitter.Language(tree_sitter_swift.language()));files=[root/'Package.swift', *(root/'MyDietNative').rglob('*.swift'), *(root/'Tests').rglob('*.swift'), *(root/'UITests').rglob('*.swift')]
for p in files: assert not parser.parse(p.read_bytes()).root_node.has_error,p
print(f'PASS: Swift syntax parser: {len(files)} files (not a typecheck).')
data=[r for f in (root/'MyDietNative/Resources').glob('*.json') for r in json.loads(f.read_text())]; ids={x['id'] for x in data}; assert len(data)==len(ids)==7793
for x in data:
 assert x['name'].strip() and set(x['per100g'])=={'calories','proteinGrams','carbohydrateGrams','fatGrams'}
 assert all(isinstance(v,(int,float)) and math.isfinite(v) and v>=0 for v in x['per100g'].values())
 assert x['per100g']['calories']<=1000 and all(x['per100g'][k]<=100 for k in ('proteinGrams','carbohydrateGrams','fatGrams'))
print('PASS: 7,793 unique USDA references, all four finite, nonnegative nutrients per 100 g.')
sources='\n'.join(p.read_text() for p in (root/'MyDietNative').glob('*.swift'))
assert 'LanguageModelSession(model: SystemLanguageModel.default)' in sources and 'Attachment(cgImage)' in sources
assert not re.search(r'URLSession\b|api\.openai|generativelanguage\.googleapis|https?://|PrivateCloudComputeLanguageModel\s*\(',sources)
assert '.glassEffect(' in sources and '.glassProminent' in sources and 'GlassEffectContainer' in sources
print('PASS: explicit local model and no networking client; native Liquid Glass controls present.')

assert all(f"Attachment(video.{name})" in sources for name in ["first", "middle", "last"])
assert "videoMaximumDuration = VideoSampling.maximumSeconds" in sources
assert "AVAssetImageGenerator" in sources and "session.prewarm()" in sources
assert all("INFOPLIST_KEY_"+key in (root/"MyDietNative.xcodeproj/project.pbxproj").read_text()
           for key in ["NSCameraUsageDescription", "NSMicrophoneUsageDescription", "NSPhotoLibraryUsageDescription"])
print("PASS: camera and audio usage strings, video sampling, three frame attachments and model prewarming.")
