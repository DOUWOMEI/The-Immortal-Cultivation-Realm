// Source/XiuXianEditor.Target.cs
using UnrealBuildTool;
using System.Collections.Generic;

public class XiuXianEditorTarget : TargetRules
{
    public XiuXianEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("XiuXian");
    }
}
