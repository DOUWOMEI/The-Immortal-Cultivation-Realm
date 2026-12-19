// Source/XiuXian.Target.cs
using UnrealBuildTool;
using System.Collections.Generic;

public class XiuXianTarget : TargetRules
{
    public XiuXianTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("XiuXian");
    }
}
