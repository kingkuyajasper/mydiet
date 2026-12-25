#!/usr/bin/env python3
"""Generate a dependency-free Xcode project from checked-in native Swift source and local catalog."""
from pathlib import Path
import hashlib
root=Path(__file__).resolve().parents[1]
project=root/'MyDietNative.xcodeproj';project.mkdir(exist_ok=True)
def uid(name): return hashlib.sha1(name.encode()).hexdigest()[:24].upper()
def qt(s): return '"'+str(s).replace('\\','\\\\').replace('"','\\"')+'"'
objects={}
def add(name,isa,fields):
    k=uid(name);objects[k]=f'{{isa = {isa}; '+fields+'};';return k
def refs(seq): return '('+''.join(x+',' for x in seq)+')'
source_refs=[];build_source=[];resource_refs=[];build_res=[]
for p in sorted((root/'MyDietNative').glob('*.swift')):
    f=add('file/'+p.name,'PBXFileReference',f'lastKnownFileType = sourcecode.swift; path = {qt(p.name)}; sourceTree = "<group>";')
    source_refs.append(f);build_source.append(add('source/'+p.name,'PBXBuildFile',f'fileRef = {f};'))
for p in sorted((root/'MyDietNative'/'Resources').glob('food-catalog-*.json')):
    f=add('file/'+p.name,'PBXFileReference',f'lastKnownFileType = text.json; path = {qt(p.name)}; sourceTree = "<group>";')
    resource_refs.append(f);build_res.append(add('resource/'+p.name,'PBXBuildFile',f'fileRef = {f};'))
resources=add('resources group','PBXGroup',f'children = {refs(resource_refs)}; path = Resources; sourceTree = "<group>";')
assets=add('asset','PBXFileReference','lastKnownFileType = folder.assetcatalog; path = Assets.xcassets; sourceTree = "<group>";')
build_res.append(add('assets build','PBXBuildFile',f'fileRef = {assets};'))
appfile=add('product file','PBXFileReference','explicitFileType = wrapper.application; includeInIndex = 0; path = myDiet.app; sourceTree = BUILT_PRODUCTS_DIR;')
ui_file = add("ui product", "PBXFileReference", 'explicitFileType = wrapper.cfbundle; includeInIndex = 0; path = MyDietUITests.xctest; sourceTree = BUILT_PRODUCTS_DIR;')
ui_source = add("ui file", "PBXFileReference", 'lastKnownFileType = sourcecode.swift; path = MealLoggingUITests.swift; sourceTree = "<group>";')
ui_group = add("ui group", "PBXGroup", f'children = {refs([ui_source])}; path = UITests; sourceTree = "<group>";')
ui_build = add("ui build", "PBXBuildFile", f"fileRef = {ui_source};")
ui_sources = add("ui sources", "PBXSourcesBuildPhase", f"buildActionMask = 2147483647; files = {refs([ui_build])}; runOnlyForDeploymentPostprocessing = 0;")
ui_frameworks = add("ui frameworks", "PBXFrameworksBuildPhase", "buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0;")
products=add('products','PBXGroup',f'children = {refs([appfile,ui_file])}; name = Products; sourceTree = "<group>";')
appgroup=add('app group','PBXGroup',f'children = {refs(source_refs+[resources,assets])}; path = MyDietNative; sourceTree = "<group>";')
main=add('main group','PBXGroup',f'children = {refs([appgroup,ui_group,products])}; sourceTree = "<group>";')
sources=add('sources phase','PBXSourcesBuildPhase',f'buildActionMask = 2147483647; files = {refs(build_source)}; runOnlyForDeploymentPostprocessing = 0;')
res=add('resources phase','PBXResourcesBuildPhase',f'buildActionMask = 2147483647; files = {refs(build_res)}; runOnlyForDeploymentPostprocessing = 0;')
frameworks=add('frameworks phase','PBXFrameworksBuildPhase','buildActionMask = 2147483647; files = (); runOnlyForDeploymentPostprocessing = 0;')
def config(label,name,settings):
    return add(label+name,'XCBuildConfiguration','buildSettings = {'+''.join(f'{qt(k) if "[" in k else k} = {qt(v)}; ' for k,v in settings.items())+f'}}; name = {name};')
base={'CLANG_ENABLE_MODULES':'YES','IPHONEOS_DEPLOYMENT_TARGET':'26.0','SDKROOT':'iphoneos','SWIFT_VERSION':'5.0','TARGETED_DEVICE_FAMILY':'1'}
proj_cfg=[config('project ',n,base|({'DEBUG_INFORMATION_FORMAT':'dwarf','SWIFT_OPTIMIZATION_LEVEL':'-Onone'} if n=='Debug' else {'SWIFT_COMPILATION_MODE':'wholemodule'})) for n in ['Debug','Release']]
appbase={'ASSETCATALOG_COMPILER_APPICON_NAME':'AppIcon','CODE_SIGN_STYLE':'Automatic','CURRENT_PROJECT_VERSION':'1','GENERATE_INFOPLIST_FILE':'YES','INFOPLIST_KEY_CFBundleDisplayName':'myDiet','INFOPLIST_KEY_NSMicrophoneUsageDescription':'The system camera may record sound with your five-second meal video. Only video frames are analyzed.', 'INFOPLIST_KEY_NSCameraUsageDescription':'myDiet uses the camera to recognize your meal on this iPhone.','INFOPLIST_KEY_NSPhotoLibraryUsageDescription':'Choose a meal photo or video for on-device recognition.','INFOPLIST_KEY_UIApplicationSceneManifest_Generation':'YES','INFOPLIST_KEY_UILaunchScreen_Generation':'YES','INFOPLIST_KEY_UISupportedInterfaceOrientations_iPhone':'UIInterfaceOrientationPortrait','IPHONEOS_DEPLOYMENT_TARGET':'26.0','MARKETING_VERSION':'0.1.0','PRODUCT_BUNDLE_IDENTIFIER':'com.kingkuyajasper.mydiet.appleintelligence.demo','PRODUCT_NAME':'myDiet','SWIFT_VERSION':'5.0','TARGETED_DEVICE_FAMILY':'1','SUPPORTS_MACCATALYST':'NO'}
def native_settings(name):
    settings = appbase.copy()
    if name == 'Debug':
        settings.update(SWIFT_ACTIVE_COMPILATION_CONDITIONS='DEBUG', SWIFT_OPTIMIZATION_LEVEL='-Onone')
    for sdk in ('iphoneos26.*', 'iphonesimulator26.*'):
        key = f'SWIFT_ACTIVE_COMPILATION_CONDITIONS[sdk={sdk}]'
        settings[key] = ('DEBUG ' if name == 'Debug' else '') + 'VISION_LABELS_ONLY'
    return settings
app_cfg=[config('target ', n, native_settings(n)) for n in ['Debug','Release']]
proj_list=add('project configs','XCConfigurationList',f'buildConfigurations = {refs(proj_cfg)}; defaultConfigurationIsVisible = 0; defaultConfigurationName = Release;')
app_list=add('target configs','XCConfigurationList',f'buildConfigurations = {refs(app_cfg)}; defaultConfigurationIsVisible = 0; defaultConfigurationName = Release;')
target=add('target','PBXNativeTarget',f'buildConfigurationList = {app_list}; buildPhases = {refs([sources,frameworks,res])}; buildRules = (); dependencies = (); name = myDiet; productName = myDiet; productReference = {appfile}; productType = "com.apple.product-type.application";')
ui_settings = {
    "CODE_SIGN_STYLE": "Automatic", "GENERATE_INFOPLIST_FILE": "YES",
    "PRODUCT_NAME": "MyDietUITests", "TEST_TARGET_NAME": "myDiet",
    "PRODUCT_BUNDLE_IDENTIFIER": "com.kingkuyajasper.mydiet.uitests",
}
ui_cfg = [config("ui ", n, ui_settings) for n in ["Debug", "Release"]]
ui_list = add("ui configs", "XCConfigurationList", f"buildConfigurations = {refs(ui_cfg)}; defaultConfigurationIsVisible = 0; defaultConfigurationName = Release;")
proxy = add("app proxy", "PBXContainerItemProxy", f'containerPortal = {uid("project")}; proxyType = 1; remoteGlobalIDString = {target}; remoteInfo = myDiet;')
dependency = add("app dependency", "PBXTargetDependency", f"target = {target}; targetProxy = {proxy};")
ui_target = add("ui target", "PBXNativeTarget", f'buildConfigurationList = {ui_list}; buildPhases = {refs([ui_sources,ui_frameworks])}; buildRules = (); dependencies = {refs([dependency])}; name = MyDietUITests; productName = MyDietUITests; productReference = {ui_file}; productType = "com.apple.product-type.bundle.ui-testing";')
proj=add('project','PBXProject',f'attributes = {{BuildIndependentTargetsInParallel = YES; LastUpgradeCheck = 2700; TargetAttributes = {{{ui_target} = {{TestTargetID = {target};}};}};}}; buildConfigurationList = {proj_list}; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; hasScannedForEncodings = 0; knownRegions = (en,Base,); mainGroup = {main}; productRefGroup = {products}; projectDirPath = ""; projectRoot = ""; targets = {refs([target,ui_target])};')
(project/'project.pbxproj').write_text('// !$*UTF8*$!\n{\narchiveVersion = 1;\nclasses = {};\nobjectVersion = 56;\nobjects = {\n'+''.join(f'\t{k} = {v}\n' for k,v in objects.items())+'};\nrootObject = '+proj+';\n}\n')
schemes=project/'xcshareddata'/'xcschemes';schemes.mkdir(parents=True,exist_ok=True)
ref=f'<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="{target}" BuildableName="myDiet.app" BlueprintName="myDiet" ReferencedContainer="container:MyDietNative.xcodeproj"/>'
ui_ref = f'<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="{ui_target}" BuildableName="MyDietUITests.xctest" BlueprintName="MyDietUITests" ReferencedContainer="container:MyDietNative.xcodeproj"/>'
(schemes/'myDiet.xcscheme').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="2700" version="1.7">
<BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES"><BuildActionEntries><BuildActionEntry buildForTesting="YES" buildForRunning="YES" buildForProfiling="YES" buildForArchiving="YES" buildForAnalyzing="YES">{ref}</BuildActionEntry><BuildActionEntry buildForTesting="YES" buildForRunning="NO" buildForProfiling="NO" buildForArchiving="NO" buildForAnalyzing="NO">{ui_ref}</BuildActionEntry></BuildActionEntries></BuildAction>
<TestAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv="YES"><Testables><TestableReference skipped="NO">{ui_ref}</TestableReference></Testables></TestAction>
<LaunchAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle="0" useCustomWorkingDirectory="NO" ignoresPersistentStateOnLaunch="NO" debugDocumentVersioning="YES"><BuildableProductRunnable runnableDebuggingMode="0">{ref}</BuildableProductRunnable></LaunchAction>
<ProfileAction buildConfiguration="Release" shouldUseLaunchSchemeArgsEnv="YES" useCustomWorkingDirectory="NO" debugDocumentVersioning="YES"><BuildableProductRunnable runnableDebuggingMode="0">{ref}</BuildableProductRunnable></ProfileAction>
<AnalyzeAction buildConfiguration="Debug"/><ArchiveAction buildConfiguration="Release" revealArchiveInOrganizer="YES"/>
</Scheme>\n''')
print('Generated project and shared scheme:',len(source_refs),'Swift files;',len(resource_refs),'catalog chunks.')
